import { generateDocNumber, getDb } from '../db/database.js';
import { postLedgerEntry } from './ledgerService.js';

export function processCustomerReturn({
  invoiceId,
  returnDate,
  items,
  settlementMode = 'account_credit',
  notes = '',
  userId,
}) {
  const db = getDb();
  if (!Array.isArray(items) || items.length === 0) {
    throw new Error('Return must include at least one item');
  }
  const invoice = db.prepare('SELECT * FROM invoices WHERE id = ?').get(invoiceId);
  if (!invoice) throw new Error('Original invoice not found');

  const dateStr = returnDate || new Date().toISOString().slice(0, 10);

  db.exec('BEGIN');
  try {
    const returnNumber = generateDocNumber(db, 'returns', 'return_number', 'RET');
    let totalRefund = 0;
    const processedLines = [];

    for (const raw of items) {
      const qty = Number(raw.quantity);
      if (!Number.isFinite(qty) || qty <= 0) continue;

      const invItem = db
        .prepare('SELECT * FROM invoice_items WHERE id = ? AND invoice_id = ?')
        .get(raw.invoice_item_id, invoiceId);
      if (!invItem) throw new Error(`Invoice item ${raw.invoice_item_id} not found`);

      const returnable = Number(invItem.quantity) - Number(invItem.returned_quantity || 0);
      if (qty > returnable) {
        throw new Error(
          `Cannot return ${qty} of "${invItem.product_name_snapshot}". Only ${returnable} remaining returnable.`
        );
      }

      const condition = raw.condition === 'damaged' ? 'damaged' : 'saleable';
      const lineAmount = Number((qty * Number(invItem.unit_price_snapshot)).toFixed(2));
      totalRefund = Number((totalRefund + lineAmount).toFixed(2));

      processedLines.push({
        invItem,
        qty,
        condition,
        lineAmount,
      });
    }

    if (processedLines.length === 0) {
      throw new Error('No valid return quantities supplied');
    }

    const retRes = db
      .prepare(
        `INSERT INTO returns (
          return_number, return_type, invoice_id, customer_id, return_date,
          total_refund_amount, settlement_mode, notes, created_by
        ) VALUES (?, 'customer_return', ?, ?, ?, ?, ?, ?, ?)`
      )
      .run(
        returnNumber,
        invoiceId,
        invoice.customer_id,
        dateStr,
        totalRefund,
        settlementMode,
        notes,
        userId
      );

    const returnId = retRes.lastInsertRowid;

    const insRetItem = db.prepare(
      `INSERT INTO return_items (
        return_id, invoice_item_id, product_id, quantity,
        unit_price_snapshot, unit_cost_snapshot, condition, line_amount
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?)`
    );

    let returnedCostTotal = 0;
    for (const line of processedLines) {
      const { invItem, qty, condition, lineAmount } = line;
      const unitCost = Number(invItem.unit_landed_cost_snapshot || 0);
      returnedCostTotal += qty * unitCost;

      insRetItem.run(
        returnId,
        invItem.id,
        invItem.product_id,
        qty,
        invItem.unit_price_snapshot,
        unitCost,
        condition,
        lineAmount
      );

      const newReturnedQty = Number((Number(invItem.returned_quantity || 0) + qty).toFixed(2));
      db.prepare('UPDATE invoice_items SET returned_quantity = ? WHERE id = ?').run(
        newReturnedQty,
        invItem.id
      );

      const prod = db.prepare('SELECT * FROM products WHERE id = ?').get(invItem.product_id);
      if (condition === 'saleable') {
        const nextSaleable = Number((Number(prod.saleable_stock) + qty).toFixed(2));
        db.prepare("UPDATE products SET saleable_stock = ?, updated_at = datetime('now') WHERE id = ?").run(
          nextSaleable,
          prod.id
        );
        db.prepare(
          `INSERT INTO stock_movements (
            product_id, movement_type, quantity, stock_bucket, reference_type,
            reference_id, unit_cost_snapshot, notes, created_by
          ) VALUES (?, 'return_saleable', ?, 'saleable', 'return', ?, ?, ?, ?)`
        ).run(
          prod.id,
          qty,
          returnId,
          unitCost,
          `Customer return (Resellable) ${returnNumber}`,
          userId
        );
      } else {
        // FRAGILE CROCKERY RULE: Damaged returns go into damaged_stock & damage_logs, NEVER saleable_stock!
        const nextDamaged = Number((Number(prod.damaged_stock) + qty).toFixed(2));
        db.prepare("UPDATE products SET damaged_stock = ?, updated_at = datetime('now') WHERE id = ?").run(
          nextDamaged,
          prod.id
        );
        db.prepare(
          `INSERT INTO stock_movements (
            product_id, movement_type, quantity, stock_bucket, reference_type,
            reference_id, unit_cost_snapshot, notes, created_by
          ) VALUES (?, 'return_damaged', ?, 'damaged', 'return', ?, ?, ?, ?)`
        ).run(
          prod.id,
          qty,
          returnId,
          unitCost,
          `Customer return (Damaged/Broken) ${returnNumber}`,
          userId
        );
        db.prepare(
          `INSERT INTO damage_logs (
            product_id, quantity, source, reason, unit_cost_snapshot, total_loss_value,
            status, logged_date, created_by
          ) VALUES (?, ?, 'customer_return', ?, ?, ?, 'logged', ?, ?)`
        ).run(
          prod.id,
          qty,
          `Returned damaged on ${returnNumber} (${invoice.invoice_number})`,
          unitCost,
          Number((qty * unitCost).toFixed(2)),
          dateStr,
          userId
        );
      }
    }

    // Update invoice returned_amount & balance_due (and keep historical profit intact; returns reduce net invoice collectable & profit snapshot proportionally or tracked via returns)
    const nextReturnedAmt = Number((Number(invoice.returned_amount || 0) + totalRefund).toFixed(2));
    const allItems = db.prepare('SELECT * FROM invoice_items WHERE invoice_id = ?').all(invoiceId);
    const fullyReturned = allItems.every(
      (it) => Number(it.returned_quantity || 0) >= Number(it.quantity)
    );
    const invStatus = fullyReturned ? 'returned' : 'partially_returned';

    const netTotal = Math.max(0, Number((Number(invoice.grand_total) - nextReturnedAmt).toFixed(2)));
    const nextDue = Math.max(0, Number((netTotal - Number(invoice.paid_amount)).toFixed(2)));
    const pStatus = nextDue <= 0.01 ? 'paid' : Number(invoice.paid_amount) > 0 ? 'partial' : 'unpaid';

    db.prepare(
      `UPDATE invoices SET
        returned_amount = ?, balance_due = ?, payment_status = ?, status = ?
       WHERE id = ?`
    ).run(nextReturnedAmt, nextDue, pStatus, invStatus, invoiceId);

    // Post customer ledger credit if customer exists & mode is account_credit or exchange
    if (invoice.customer_id && settlementMode === 'account_credit') {
      postLedgerEntry(db, {
        partyType: 'customer',
        partyId: invoice.customer_id,
        entryDate: dateStr,
        entryType: 'return_credit',
        referenceNo: returnNumber,
        description: `Return Credit ${returnNumber} against ${invoice.invoice_number}`,
        debit: 0,
        credit: totalRefund,
      });
    }

    db.exec('COMMIT');
    return getReturnById(returnId);
  } catch (err) {
    db.exec('ROLLBACK');
    throw err;
  }
}

export function getReturnById(id) {
  const db = getDb();
  const ret = db
    .prepare(
      `SELECT r.*, i.invoice_number, c.name as customer_name
       FROM returns r
       LEFT JOIN invoices i ON i.id = r.invoice_id
       LEFT JOIN customers c ON c.id = r.customer_id
       WHERE r.id = ?`
    )
    .get(id);
  if (!ret) return null;
  const items = db
    .prepare(
      `SELECT ri.*, p.name as product_name, p.sku
       FROM return_items ri
       JOIN products p ON p.id = ri.product_id
       WHERE ri.return_id = ?`
    )
    .all(id);
  return { ...ret, items };
}

export function listReturns() {
  const db = getDb();
  return db
    .prepare(
      `SELECT r.*, i.invoice_number, c.name as customer_name
       FROM returns r
       LEFT JOIN invoices i ON i.id = r.invoice_id
       LEFT JOIN customers c ON c.id = r.customer_id
       ORDER BY r.return_date DESC, r.id DESC`
    )
    .all();
}

export function logBrokenOrDamagedStock({
  productId,
  quantity,
  source = 'warehouse',
  reason,
  loggedDate,
  deductFromSaleable = true,
  userId,
}) {
  const db = getDb();
  const qty = Number(quantity);
  if (!Number.isFinite(qty) || qty <= 0) {
    throw new Error('Damaged quantity must be greater than zero');
  }
  const prod = db.prepare('SELECT * FROM products WHERE id = ?').get(productId);
  if (!prod) throw new Error('Product not found');

  if (deductFromSaleable && Number(prod.saleable_stock) < qty) {
    throw new Error(
      `Cannot mark ${qty} units damaged from saleable stock. Only ${prod.saleable_stock} saleable units available.`
    );
  }

  const dateStr = loggedDate || new Date().toISOString().slice(0, 10);
  const unitCost = Number(prod.landed_cost || prod.purchase_cost || 0);
  const totalLoss = Number((qty * unitCost).toFixed(2));

  db.exec('BEGIN');
  try {
    if (deductFromSaleable) {
      const nextSaleable = Number((Number(prod.saleable_stock) - qty).toFixed(2));
      db.prepare("UPDATE products SET saleable_stock = ?, updated_at = datetime('now') WHERE id = ?").run(
        nextSaleable,
        prod.id
      );
      db.prepare(
        `INSERT INTO stock_movements (
          product_id, movement_type, quantity, stock_bucket, reference_type,
          unit_cost_snapshot, notes, created_by
        ) VALUES (?, 'damage_writeoff', ?, 'saleable', 'damage_log', ?, ?, ?)`
      ).run(prod.id, qty, unitCost, `Moved to damaged (${source}): ${reason}`, userId);
    }

    const nextDamaged = Number((Number(prod.damaged_stock) + qty).toFixed(2));
    db.prepare("UPDATE products SET damaged_stock = ?, updated_at = datetime('now') WHERE id = ?").run(
      nextDamaged,
      prod.id
    );
    db.prepare(
      `INSERT INTO stock_movements (
        product_id, movement_type, quantity, stock_bucket, reference_type,
        unit_cost_snapshot, notes, created_by
      ) VALUES (?, 'damage_writeoff', ?, 'damaged', 'damage_log', ?, ?, ?)`
    ).run(prod.id, qty, unitCost, `Damaged stock recorded (${source}): ${reason}`, userId);

    const res = db
      .prepare(
        `INSERT INTO damage_logs (
          product_id, quantity, source, reason, unit_cost_snapshot, total_loss_value,
          status, logged_date, created_by
        ) VALUES (?, ?, ?, ?, ?, ?, 'logged', ?, ?)`
      )
      .run(prod.id, qty, source, reason || 'Fragile crockery breakage', unitCost, totalLoss, dateStr, userId);

    db.exec('COMMIT');
    return db.prepare('SELECT * FROM damage_logs WHERE id = ?').get(res.lastInsertRowid);
  } catch (err) {
    db.exec('ROLLBACK');
    throw err;
  }
}

export function disposeDamagedLog(damageLogId, userId) {
  const db = getDb();
  const log = db.prepare('SELECT * FROM damage_logs WHERE id = ?').get(damageLogId);
  if (!log) throw new Error('Damage record not found');
  if (log.status === 'disposed') throw new Error('Already disposed');

  const prod = db.prepare('SELECT * FROM products WHERE id = ?').get(log.product_id);
  db.exec('BEGIN');
  try {
    const nextDamaged = Math.max(0, Number((Number(prod.damaged_stock) - Number(log.quantity)).toFixed(2)));
    db.prepare("UPDATE products SET damaged_stock = ?, updated_at = datetime('now') WHERE id = ?").run(
      nextDamaged,
      prod.id
    );
    db.prepare("UPDATE damage_logs SET status = 'disposed' WHERE id = ?").run(damageLogId);
    db.prepare(
      `INSERT INTO stock_movements (
        product_id, movement_type, quantity, stock_bucket, reference_type,
        reference_id, unit_cost_snapshot, notes, created_by
      ) VALUES (?, 'damage_disposal', ?, 'damaged', 'damage_log', ?, ?, 'Disposed broken stock', ?)`
    ).run(prod.id, log.quantity, damageLogId, log.unit_cost_snapshot, userId);

    db.exec('COMMIT');
    return db.prepare('SELECT * FROM damage_logs WHERE id = ?').get(damageLogId);
  } catch (err) {
    db.exec('ROLLBACK');
    throw err;
  }
}

export function listDamageLogs() {
  const db = getDb();
  return db
    .prepare(
      `SELECT d.*, p.name as product_name, p.sku, p.barcode, c.name as category_name
       FROM damage_logs d
       JOIN products p ON p.id = d.product_id
       JOIN categories c ON c.id = p.category_id
       ORDER BY d.logged_date DESC, d.id DESC`
    )
    .all();
}
