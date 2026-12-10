import { generateDocNumber, getDb } from '../db/database.js';

export function recalculatePartyLedger(db, partyType, partyId) {
  const col = partyType === 'customer' ? 'customer_id' : 'supplier_id';
  const table = partyType === 'customer' ? 'customers' : 'suppliers';

  const entries = db
    .prepare(
      `SELECT * FROM ledger_entries
       WHERE party_type = ? AND ${col} = ?
       ORDER BY entry_date ASC, id ASC`
    )
    .all(partyType, partyId);

  let balance = 0;
  const updateStmt = db.prepare('UPDATE ledger_entries SET running_balance = ? WHERE id = ?');
  for (const entry of entries) {
    if (partyType === 'customer') {
      // Customer Receivable: Debit increases balance owed by customer; Credit decreases it
      balance = Number((balance + Number(entry.debit || 0) - Number(entry.credit || 0)).toFixed(2));
    } else {
      // Supplier Payable: Credit increases balance owed to supplier; Debit decreases it
      balance = Number((balance + Number(entry.credit || 0) - Number(entry.debit || 0)).toFixed(2));
    }
    updateStmt.run(balance, entry.id);
  }

  db.prepare(`UPDATE ${table} SET current_balance = ? WHERE id = ?`).run(balance, partyId);
  return balance;
}

export function postLedgerEntry(db, {
  partyType,
  partyId,
  entryDate,
  entryType,
  referenceNo = '',
  description,
  debit = 0,
  credit = 0,
}) {
  const customerId = partyType === 'customer' ? partyId : null;
  const supplierId = partyType === 'supplier' ? partyId : null;
  db.prepare(
    `INSERT INTO ledger_entries (
      party_type, customer_id, supplier_id, entry_date, entry_type,
      reference_no, description, debit, credit, running_balance
    ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, 0)`
  ).run(
    partyType,
    customerId,
    supplierId,
    entryDate,
    entryType,
    referenceNo,
    description,
    Number(debit || 0),
    Number(credit || 0)
  );

  return recalculatePartyLedger(db, partyType, partyId);
}

export function getPartyStatement(partyType, partyId, { fromDate, toDate } = {}) {
  const db = getDb();
  const col = partyType === 'customer' ? 'customer_id' : 'supplier_id';
  const partyTable = partyType === 'customer' ? 'customers' : 'suppliers';
  const party = db.prepare(`SELECT * FROM ${partyTable} WHERE id = ?`).get(partyId);
  if (!party) {
    throw new Error(`${partyType === 'customer' ? 'Customer' : 'Supplier'} not found`);
  }

  let sql = `SELECT * FROM ledger_entries WHERE party_type = ? AND ${col} = ?`;
  const params = [partyType, partyId];
  if (fromDate) {
    sql += ' AND entry_date >= ?';
    params.push(fromDate);
  }
  if (toDate) {
    sql += ' AND entry_date <= ?';
    params.push(toDate);
  }
  sql += ' ORDER BY entry_date ASC, id ASC';
  const entries = db.prepare(sql).all(...params);

  let openingPeriodBalance = 0;
  if (fromDate) {
    const prev = db
      .prepare(
        `SELECT running_balance FROM ledger_entries
         WHERE party_type = ? AND ${col} = ? AND entry_date < ?
         ORDER BY entry_date DESC, id DESC LIMIT 1`
      )
      .get(partyType, partyId, fromDate);
    openingPeriodBalance = prev ? prev.running_balance : 0;
  }

  const totalDebit = entries.reduce((s, e) => s + Number(e.debit || 0), 0);
  const totalCredit = entries.reduce((s, e) => s + Number(e.credit || 0), 0);

  return {
    party,
    partyType,
    openingPeriodBalance,
    totalDebit: Number(totalDebit.toFixed(2)),
    totalCredit: Number(totalCredit.toFixed(2)),
    closingBalance: party.current_balance,
    entries,
  };
}

export function recordPayment({
  partyType,
  partyId,
  invoiceId = null,
  purchaseId = null,
  amount,
  paymentMethod = 'cash',
  referenceNo = '',
  paymentDate,
  notes = '',
  userId,
}) {
  const db = getDb();
  const amt = Number(amount);
  if (!Number.isFinite(amt) || amt <= 0) {
    throw new Error('Payment amount must be greater than zero');
  }
  const dateStr = paymentDate || new Date().toISOString().slice(0, 10);

  db.exec('BEGIN');
  try {
    const paymentNumber = generateDocNumber(db, 'payments', 'payment_number', 'PAY');

    if (partyType === 'customer') {
      const customer = db.prepare('SELECT * FROM customers WHERE id = ?').get(partyId);
      if (!customer) throw new Error('Customer not found');

      let desc = `Payment received (${paymentMethod})`;
      if (invoiceId) {
        const inv = db.prepare('SELECT * FROM invoices WHERE id = ? AND customer_id = ?').get(invoiceId, partyId);
        if (!inv) throw new Error('Invoice not found for this customer');
        const newPaid = Number((Number(inv.paid_amount) + amt).toFixed(2));
        const netTotal = Number((Number(inv.grand_total) - Number(inv.returned_amount || 0)).toFixed(2));
        const newDue = Math.max(0, Number((netTotal - newPaid).toFixed(2)));
        const pStatus = newDue <= 0.01 ? 'paid' : newPaid > 0 ? 'partial' : 'unpaid';
        db.prepare('UPDATE invoices SET paid_amount = ?, balance_due = ?, payment_status = ? WHERE id = ?').run(
          newPaid,
          newDue,
          pStatus,
          inv.id
        );
        desc = `Installment / Payment against ${inv.invoice_number} (${paymentMethod})`;
      } else {
        // Auto-allocate payment across oldest unpaid/partial invoices if no specific invoice selected
        let remaining = amt;
        const openInvoices = db
          .prepare(
            `SELECT * FROM invoices
             WHERE customer_id = ? AND balance_due > 0 AND status != 'cancelled'
             ORDER BY invoice_date ASC, id ASC`
          )
          .all(partyId);
        for (const inv of openInvoices) {
          if (remaining <= 0) break;
          const apply = Math.min(remaining, Number(inv.balance_due));
          const newPaid = Number((Number(inv.paid_amount) + apply).toFixed(2));
          const newDue = Math.max(0, Number((Number(inv.balance_due) - apply).toFixed(2)));
          const pStatus = newDue <= 0.01 ? 'paid' : 'partial';
          db.prepare('UPDATE invoices SET paid_amount = ?, balance_due = ?, payment_status = ? WHERE id = ?').run(
            newPaid,
            newDue,
            pStatus,
            inv.id
          );
          remaining = Number((remaining - apply).toFixed(2));
        }
      }

      const res = db
        .prepare(
          `INSERT INTO payments (
            payment_number, party_type, customer_id, invoice_id, amount,
            payment_method, reference_no, payment_date, notes, created_by
          ) VALUES (?, 'customer', ?, ?, ?, ?, ?, ?, ?, ?)`
        )
        .run(paymentNumber, partyId, invoiceId, amt, paymentMethod, referenceNo, dateStr, notes, userId);

      const newBalance = postLedgerEntry(db, {
        partyType: 'customer',
        partyId,
        entryDate: dateStr,
        entryType: 'payment',
        referenceNo: paymentNumber,
        description: notes ? `${desc} — ${notes}` : desc,
        debit: 0,
        credit: amt,
      });

      db.exec('COMMIT');
      return {
        payment: db.prepare('SELECT * FROM payments WHERE id = ?').get(res.lastInsertRowid),
        newBalance,
      };
    }

    if (partyType === 'supplier') {
      const supplier = db.prepare('SELECT * FROM suppliers WHERE id = ?').get(partyId);
      if (!supplier) throw new Error('Supplier not found');

      let desc = `Payment to supplier (${paymentMethod})`;
      if (purchaseId) {
        const pur = db.prepare('SELECT * FROM purchases WHERE id = ? AND supplier_id = ?').get(purchaseId, partyId);
        if (!pur) throw new Error('Purchase bill not found for this supplier');
        const newPaid = Number((Number(pur.paid_amount) + amt).toFixed(2));
        const newDue = Math.max(0, Number((Number(pur.grand_total) - newPaid).toFixed(2)));
        const pStatus = newDue <= 0.01 ? 'paid' : newPaid > 0 ? 'partial' : 'unpaid';
        db.prepare('UPDATE purchases SET paid_amount = ?, balance_due = ?, payment_status = ? WHERE id = ?').run(
          newPaid,
          newDue,
          pStatus,
          pur.id
        );
        desc = `Payment against ${pur.purchase_number} (${paymentMethod})`;
      } else {
        let remaining = amt;
        const openPurchases = db
          .prepare(
            `SELECT * FROM purchases
             WHERE supplier_id = ? AND balance_due > 0
             ORDER BY purchase_date ASC, id ASC`
          )
          .all(partyId);
        for (const pur of openPurchases) {
          if (remaining <= 0) break;
          const apply = Math.min(remaining, Number(pur.balance_due));
          const newPaid = Number((Number(pur.paid_amount) + apply).toFixed(2));
          const newDue = Math.max(0, Number((Number(pur.balance_due) - apply).toFixed(2)));
          const pStatus = newDue <= 0.01 ? 'paid' : 'partial';
          db.prepare('UPDATE purchases SET paid_amount = ?, balance_due = ?, payment_status = ? WHERE id = ?').run(
            newPaid,
            newDue,
            pStatus,
            pur.id
          );
          remaining = Number((remaining - apply).toFixed(2));
        }
      }

      const res = db
        .prepare(
          `INSERT INTO payments (
            payment_number, party_type, supplier_id, purchase_id, amount,
            payment_method, reference_no, payment_date, notes, created_by
          ) VALUES (?, 'supplier', ?, ?, ?, ?, ?, ?, ?, ?)`
        )
        .run(paymentNumber, partyId, purchaseId, amt, paymentMethod, referenceNo, dateStr, notes, userId);

      const newBalance = postLedgerEntry(db, {
        partyType: 'supplier',
        partyId,
        entryDate: dateStr,
        entryType: 'payment',
        referenceNo: paymentNumber,
        description: notes ? `${desc} — ${notes}` : desc,
        debit: amt,
        credit: 0,
      });

      db.exec('COMMIT');
      return {
        payment: db.prepare('SELECT * FROM payments WHERE id = ?').get(res.lastInsertRowid),
        newBalance,
      };
    }

    throw new Error('Invalid partyType');
  } catch (err) {
    db.exec('ROLLBACK');
    throw err;
  }
}
