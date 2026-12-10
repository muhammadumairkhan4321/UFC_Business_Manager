import { generateDocNumber, getDb } from '../db/database.js';
import { postLedgerEntry } from './ledgerService.js';

export function createPurchase({
  supplierId,
  purchaseDate,
  items,
  expenses = [],
  paidAmount = 0,
  paymentMethod = 'cash',
  notes = '',
  userId,
}) {
  const db = getDb();
  if (!Array.isArray(items) || items.length === 0) {
    throw new Error('Purchase must contain at least one product item');
  }
  const supplier = db.prepare('SELECT * FROM suppliers WHERE id = ?').get(supplierId);
  if (!supplier) throw new Error('Supplier not found');

  const dateStr = purchaseDate || new Date().toISOString().slice(0, 10);

  db.exec('BEGIN');
  try {
    const purchaseNumber = generateDocNumber(db, 'purchases', 'purchase_number', 'PUR');

    const normalizedItems = items.map((item) => {
      const qty = Number(item.quantity);
      const unitCost = Number(item.unit_purchase_cost);
      if (!Number.isFinite(qty) || qty <= 0) throw new Error('Item quantity must be > 0');
      if (!Number.isFinite(unitCost) || unitCost < 0) throw new Error('Unit purchase cost must be >= 0');
      const prod = db.prepare('SELECT * FROM products WHERE id = ?').get(item.product_id);
      if (!prod) throw new Error(`Product ID ${item.product_id} not found`);
      return {
        product: prod,
        quantity: qty,
        unitPurchaseCost: unitCost,
        lineSubtotal: Number((qty * unitCost).toFixed(2)),
      };
    });

    const subtotal = Number(
      normalizedItems.reduce((s, it) => s + it.lineSubtotal, 0).toFixed(2)
    );
    const validExpenses = (expenses || [])
      .filter((e) => e && e.expense_label && Number(e.amount) > 0)
      .map((e) => ({
        expense_label: String(e.expense_label).trim(),
        amount: Number(Number(e.amount).toFixed(2)),
      }));
    const additionalExpensesTotal = Number(
      validExpenses.reduce((s, e) => s + e.amount, 0).toFixed(2)
    );
    const grandTotal = Number((subtotal + additionalExpensesTotal).toFixed(2));
    const paid = Math.min(grandTotal, Math.max(0, Number(paidAmount || 0)));
    const balanceDue = Number((grandTotal - paid).toFixed(2));
    const paymentStatus = balanceDue <= 0.01 ? 'paid' : paid > 0 ? 'partial' : 'unpaid';

    const purRes = db
      .prepare(
        `INSERT INTO purchases (
          purchase_number, supplier_id, purchase_date, subtotal, additional_expenses_total,
          grand_total, paid_amount, balance_due, payment_status, notes, created_by
        ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
      )
      .run(
        purchaseNumber,
        supplierId,
        dateStr,
        subtotal,
        additionalExpensesTotal,
        grandTotal,
        paid,
        balanceDue,
        paymentStatus,
        notes,
        userId
      );

    const purchaseId = purRes.lastInsertRowid;

    const insExp = db.prepare(
      'INSERT INTO purchase_expenses (purchase_id, expense_label, amount) VALUES (?, ?, ?)'
    );
    for (const exp of validExpenses) {
      insExp.run(purchaseId, exp.expense_label, exp.amount);
    }

    const totalUnits = normalizedItems.reduce((s, it) => s + it.quantity, 0);
    const insItem = db.prepare(
      `INSERT INTO purchase_items (
        purchase_id, product_id, quantity, unit_purchase_cost,
        allocated_expense_per_unit, unit_landed_cost, line_total
      ) VALUES (?, ?, ?, ?, ?, ?, ?)`
    );

    for (const item of normalizedItems) {
      // Proportional allocation of freight/customs/cartage by item value (fallback by unit count if subtotal is 0)
      const itemExpenseShare =
        subtotal > 0
          ? (item.lineSubtotal / subtotal) * additionalExpensesTotal
          : (item.quantity / totalUnits) * additionalExpensesTotal;
      const allocatedPerUnit = Number((itemExpenseShare / item.quantity).toFixed(4));
      const unitLandedCost = Number((item.unitPurchaseCost + allocatedPerUnit).toFixed(2));
      const lineTotal = Number((item.lineSubtotal + itemExpenseShare).toFixed(2));

      insItem.run(
        purchaseId,
        item.product.id,
        item.quantity,
        item.unitPurchaseCost,
        allocatedPerUnit,
        unitLandedCost,
        lineTotal
      );

      // Weighted average landed cost against existing saleable stock
      const oldStock = Math.max(0, Number(item.product.saleable_stock || 0));
      const oldLanded = Number(item.product.landed_cost || item.product.purchase_cost || 0);
      const newStock = Number((oldStock + item.quantity).toFixed(2));
      const newWeightedLanded =
        newStock > 0
          ? Number((((oldStock * oldLanded) + (item.quantity * unitLandedCost)) / newStock).toFixed(2))
          : unitLandedCost;

      db.prepare(
        `UPDATE products SET
          purchase_cost = ?,
          landed_cost = ?,
          saleable_stock = ?,
          updated_at = datetime('now')
         WHERE id = ?`
      ).run(item.unitPurchaseCost, newWeightedLanded, newStock, item.product.id);

      db.prepare(
        `INSERT INTO stock_movements (
          product_id, movement_type, quantity, stock_bucket, reference_type,
          reference_id, unit_cost_snapshot, notes, created_by
        ) VALUES (?, 'purchase_in', ?, 'saleable', 'purchase', ?, ?, ?, ?)`
      ).run(
        item.product.id,
        item.quantity,
        purchaseId,
        unitLandedCost,
        `Purchase ${purchaseNumber} (Landed cost: ${unitLandedCost})`,
        userId
      );
    }

    // Supplier Ledger: Credit for purchase bill (Note: goods subtotal goes to supplier; expenses if paid separately or included in bill?
    // Wait: if additional expenses are on supplier invoice, supplier gets grandTotal; let's credit supplier for subtotal if expenses are paid externally OR grandTotal if part of purchase bill.
    // Standard wholesale practice: Supplier bill = subtotal (goods) if freight is paid to transporter, OR grandTotal if supplier charges freight.
    // To keep supplier balance exact with purchase.balance_due, credit supplier for grandTotal when additionalExpenses are on bill, or let's support that cleanly: grandTotal matches paidAmount + balanceDue!)
    postLedgerEntry(db, {
      partyType: 'supplier',
      partyId: supplierId,
      entryDate: dateStr,
      entryType: 'purchase',
      referenceNo: purchaseNumber,
      description: `Purchase ${purchaseNumber} (${normalizedItems.length} items${additionalExpensesTotal > 0 ? ` + Expenses ${additionalExpensesTotal}` : ''})`,
      debit: 0,
      credit: grandTotal,
    });

    if (paid > 0) {
      const paymentNumber = generateDocNumber(db, 'payments', 'payment_number', 'PAY');
      db.prepare(
        `INSERT INTO payments (
          payment_number, party_type, supplier_id, purchase_id, amount,
          payment_method, reference_no, payment_date, notes, created_by
        ) VALUES (?, 'supplier', ?, ?, ?, ?, ?, ?, ?, ?)`
      ).run(
        paymentNumber,
        supplierId,
        purchaseId,
        paid,
        paymentMethod,
        purchaseNumber,
        dateStr,
        `Initial payment for ${purchaseNumber}`,
        userId
      );

      postLedgerEntry(db, {
        partyType: 'supplier',
        partyId: supplierId,
        entryDate: dateStr,
        entryType: 'payment',
        referenceNo: paymentNumber,
        description: `Payment for ${purchaseNumber} (${paymentMethod})`,
        debit: paid,
        credit: 0,
      });
    }

    db.exec('COMMIT');
    return getPurchaseById(purchaseId);
  } catch (err) {
    db.exec('ROLLBACK');
    throw err;
  }
}

export function listPurchases() {
  const db = getDb();
  return db
    .prepare(
      `SELECT p.*, s.name as supplier_name, s.company_name as supplier_company
       FROM purchases p
       JOIN suppliers s ON s.id = p.supplier_id
       ORDER BY p.purchase_date DESC, p.id DESC`
    )
    .all();
}

export function getPurchaseById(id) {
  const db = getDb();
  const purchase = db
    .prepare(
      `SELECT p.*, s.name as supplier_name, s.company_name as supplier_company, s.phone as supplier_phone
       FROM purchases p
       JOIN suppliers s ON s.id = p.supplier_id
       WHERE p.id = ?`
    )
    .get(id);
  if (!purchase) return null;

  const items = db
    .prepare(
      `SELECT pi.*, pr.name as product_name, pr.sku, pr.barcode
       FROM purchase_items pi
       JOIN products pr ON pr.id = pi.product_id
       WHERE pi.purchase_id = ?`
    )
    .all(id);
  const expenses = db
    .prepare('SELECT * FROM purchase_expenses WHERE purchase_id = ?')
    .all(id);

  return { ...purchase, items, expenses };
}
