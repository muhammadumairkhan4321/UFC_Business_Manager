import { generateDocNumber, getDb } from '../db/database.js';
import { postLedgerEntry } from './ledgerService.js';
import { resolveCustomerProductPrice, upsertCustomerPrice } from './pricingService.js';

export function createSaleInvoice({
  customerId = null,
  customerName = '',
  saleMode = 'retail',
  invoiceDate,
  items,
  discountAmount = 0,
  taxAmount = 0,
  deliveryCharges = 0,
  paidAmount = 0,
  paymentMethod = 'cash',
  notes = '',
  userId,
}) {
  const db = getDb();
  if (!Array.isArray(items) || items.length === 0) {
    throw new Error('Invoice must include at least one product');
  }

  let customer = null;
  if (customerId) {
    customer = db.prepare('SELECT * FROM customers WHERE id = ?').get(customerId);
    if (!customer) throw new Error('Customer not found');
  }

  const resolvedMode =
    saleMode || (customer?.customer_type === 'retailer' ? 'wholesale' : 'retail');
  const dateStr = invoiceDate || new Date().toISOString().slice(0, 10);

  db.exec('BEGIN');
  try {
    const invoiceNumber = generateDocNumber(db, 'invoices', 'invoice_number', 'UFC');

    const lineRecords = [];
    let subtotal = 0;
    let totalCostSnapshot = 0;

    for (const rawItem of items) {
      const qty = Number(rawItem.quantity);
      if (!Number.isFinite(qty) || qty <= 0) {
        throw new Error('Item quantity must be greater than zero');
      }

      const product = db.prepare('SELECT * FROM products WHERE id = ?').get(rawItem.product_id);
      if (!product) throw new Error(`Product ID ${rawItem.product_id} not found`);

      // FRAGILE CROCKERY RULE: Only saleable_stock can be sold; damaged_stock is NEVER counted!
      if (Number(product.saleable_stock) < qty) {
        throw new Error(
          `Insufficient saleable stock for "${product.name}". Available: ${product.saleable_stock}, Requested: ${qty} (Damaged stock ${product.damaged_stock} cannot be sold)`
        );
      }

      const pricing = resolveCustomerProductPrice(customerId, product.id, resolvedMode);
      const hasCustomPrice =
        rawItem.unit_price !== undefined &&
        rawItem.unit_price !== null &&
        Number(rawItem.unit_price) !== pricing.unitPrice;

      const unitPrice =
        rawItem.unit_price !== undefined && rawItem.unit_price !== null
          ? Number(rawItem.unit_price)
          : pricing.unitPrice;

      if (!Number.isFinite(unitPrice) || unitPrice < 0) {
        throw new Error(`Invalid price for "${product.name}"`);
      }

      const priceSource = hasCustomPrice ? 'manual_override' : pricing.priceSource;

      // Save negotiated price for this retailer if requested
      if (
        rawItem.save_negotiated_price &&
        customer &&
        customer.customer_type === 'retailer'
      ) {
        upsertCustomerPrice({
          customerId: customer.id,
          productId: product.id,
          negotiatedPrice: unitPrice,
          notes: `Saved from invoice ${invoiceNumber}`,
          userId,
        });
      }

      const unitPurchaseCost = Number(product.purchase_cost || 0);
      const unitLandedCost = Number(product.landed_cost || product.purchase_cost || 0);
      const lineTotal = Number((qty * unitPrice).toFixed(2));
      const lineCost = Number((qty * unitLandedCost).toFixed(2));
      const lineProfit = Number((lineTotal - lineCost).toFixed(2));

      subtotal = Number((subtotal + lineTotal).toFixed(2));
      totalCostSnapshot = Number((totalCostSnapshot + lineCost).toFixed(2));

      lineRecords.push({
        product,
        quantity: qty,
        unitPrice,
        priceSource,
        unitPurchaseCost,
        unitLandedCost,
        lineTotal,
        lineCost,
        lineProfit,
      });
    }

    const discount = Math.max(0, Number(discountAmount || 0));
    const tax = Math.max(0, Number(taxAmount || 0));
    const delivery = Math.max(0, Number(deliveryCharges || 0));
    const grandTotal = Math.max(0, Number((subtotal - discount + tax + delivery).toFixed(2)));
    const paid = Math.min(grandTotal, Math.max(0, Number(paidAmount || 0)));
    const balanceDue = Number((grandTotal - paid).toFixed(2));
    const paymentStatus = balanceDue <= 0.01 ? 'paid' : paid > 0 ? 'partial' : 'unpaid';

    // Net sales revenue excluding pass-through tax minus discount minus landed COGS = immutable invoice profit
    const netRevenueExTaxDelivery = Math.max(0, subtotal - discount);
    const totalProfitSnapshot = Number((netRevenueExTaxDelivery - totalCostSnapshot).toFixed(2));

    // Credit limit check if customer has a positive credit limit and balance increases
    if (customer && Number(customer.credit_limit) > 0 && balanceDue > 0) {
      const projectedBalance = Number(customer.current_balance) + balanceDue;
      if (projectedBalance > Number(customer.credit_limit)) {
        throw new Error(
          `Credit limit exceeded for ${customer.name}. Limit: ${customer.credit_limit}, Projected Balance: ${projectedBalance.toFixed(2)}`
        );
      }
    }

    const invCustomerName = customer
      ? customer.business_name
        ? `${customer.name} (${customer.business_name})`
        : customer.name
      : customerName?.trim() || 'Walk-In Customer';

    const invRes = db
      .prepare(
        `INSERT INTO invoices (
          invoice_number, customer_id, customer_name_snapshot, sale_mode, invoice_date,
          subtotal, discount_amount, tax_amount, delivery_charges, grand_total,
          paid_amount, balance_due, returned_amount, payment_status, status,
          total_cost_snapshot, total_profit_snapshot, notes, created_by
        ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 0, ?, 'completed', ?, ?, ?, ?)`
      )
      .run(
        invoiceNumber,
        customer ? customer.id : null,
        invCustomerName,
        resolvedMode,
        dateStr,
        subtotal,
        discount,
        tax,
        delivery,
        grandTotal,
        paid,
        balanceDue,
        paymentStatus,
        totalCostSnapshot,
        totalProfitSnapshot,
        notes,
        userId
      );

    const invoiceId = invRes.lastInsertRowid;

    const insLine = db.prepare(
      `INSERT INTO invoice_items (
        invoice_id, product_id, product_name_snapshot, sku_snapshot, barcode_snapshot,
        quantity, returned_quantity, unit_price_snapshot, price_source,
        unit_purchase_cost_snapshot, unit_landed_cost_snapshot,
        line_total, line_cost_snapshot, line_profit_snapshot
      ) VALUES (?, ?, ?, ?, ?, ?, 0, ?, ?, ?, ?, ?, ?, ?)`
    );

    for (const line of lineRecords) {
      insLine.run(
        invoiceId,
        line.product.id,
        line.product.name,
        line.product.sku,
        line.product.barcode,
        line.quantity,
        line.unitPrice,
        line.priceSource,
        line.unitPurchaseCost,
        line.unitLandedCost,
        line.lineTotal,
        line.lineCost,
        line.lineProfit
      );

      // Deduct saleable stock
      const nextSaleable = Number((Number(line.product.saleable_stock) - line.quantity).toFixed(2));
      db.prepare("UPDATE products SET saleable_stock = ?, updated_at = datetime('now') WHERE id = ?").run(
        nextSaleable,
        line.product.id
      );

      db.prepare(
        `INSERT INTO stock_movements (
          product_id, movement_type, quantity, stock_bucket, reference_type,
          reference_id, unit_cost_snapshot, notes, created_by
        ) VALUES (?, 'sale_out', ?, 'saleable', 'invoice', ?, ?, ?, ?)`
      ).run(
        line.product.id,
        line.quantity,
        invoiceId,
        line.unitLandedCost,
        `Sold on ${invoiceNumber}`,
        userId
      );
    }

    // Customer Ledger Posting
    if (customer) {
      postLedgerEntry(db, {
        partyType: 'customer',
        partyId: customer.id,
        entryDate: dateStr,
        entryType: 'invoice',
        referenceNo: invoiceNumber,
        description: `Sales Invoice ${invoiceNumber} (${lineRecords.length} items)`,
        debit: grandTotal,
        credit: 0,
      });

      if (paid > 0) {
        const paymentNumber = generateDocNumber(db, 'payments', 'payment_number', 'PAY');
        db.prepare(
          `INSERT INTO payments (
            payment_number, party_type, customer_id, invoice_id, amount,
            payment_method, reference_no, payment_date, notes, created_by
          ) VALUES (?, 'customer', ?, ?, ?, ?, ?, ?, ?, ?)`
        ).run(
          paymentNumber,
          customer.id,
          invoiceId,
          paid,
          paymentMethod,
          invoiceNumber,
          dateStr,
          `Payment at billing for ${invoiceNumber}`,
          userId
        );

        postLedgerEntry(db, {
          partyType: 'customer',
          partyId: customer.id,
          entryDate: dateStr,
          entryType: 'payment',
          referenceNo: paymentNumber,
          description: `Payment received for ${invoiceNumber} (${paymentMethod})`,
          debit: 0,
          credit: paid,
        });
      }
    }

    db.exec('COMMIT');
    return getInvoiceById(invoiceId);
  } catch (err) {
    db.exec('ROLLBACK');
    throw err;
  }
}

export function listInvoices({ search = '', customerId = null, paymentStatus = '' } = {}) {
  const db = getDb();
  let sql = `
    SELECT i.*, u.full_name as created_by_name
    FROM invoices i
    LEFT JOIN users u ON u.id = i.created_by
    WHERE 1=1
  `;
  const params = [];
  if (search) {
    const q = `%${search.trim()}%`;
    sql += ' AND (i.invoice_number LIKE ? OR i.customer_name_snapshot LIKE ?)';
    params.push(q, q);
  }
  if (customerId) {
    sql += ' AND i.customer_id = ?';
    params.push(Number(customerId));
  }
  if (paymentStatus) {
    sql += ' AND i.payment_status = ?';
    params.push(paymentStatus);
  }
  sql += ' ORDER BY i.invoice_date DESC, i.id DESC';
  return db.prepare(sql).all(...params);
}

export function getInvoiceById(id) {
  const db = getDb();
  const invoice = db
    .prepare(
      `SELECT i.*, c.phone as customer_phone, c.address as customer_address,
        c.business_name as customer_business, u.full_name as created_by_name
       FROM invoices i
       LEFT JOIN customers c ON c.id = i.customer_id
       LEFT JOIN users u ON u.id = i.created_by
       WHERE i.id = ?`
    )
    .get(id);
  if (!invoice) return null;

  const items = db
    .prepare('SELECT * FROM invoice_items WHERE invoice_id = ? ORDER BY id ASC')
    .all(id);
  const payments = db
    .prepare('SELECT * FROM payments WHERE invoice_id = ? ORDER BY payment_date ASC, id ASC')
    .all(id);

  return { ...invoice, items, payments };
}
