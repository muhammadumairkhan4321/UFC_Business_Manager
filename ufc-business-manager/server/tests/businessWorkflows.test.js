import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import http from 'node:http';
import { createApp } from '../src/app.js';
import { closeDatabase, getDb } from '../src/db/database.js';
import { createBackup, restoreFromBackupFile } from '../src/services/backupService.js';

let server;
let baseUrl;
let tempDir;
let adminToken;
let staffToken;

async function api(route, { method = 'GET', body = null, token = adminToken } = {}) {
  const headers = {};
  if (token) headers.Authorization = `Bearer ${token}`;
  if (body !== null) headers['Content-Type'] = 'application/json';
  const res = await fetch(`${baseUrl}/api/v1${route}`, {
    method,
    headers,
    body: body !== null ? JSON.stringify(body) : undefined,
  });
  const contentType = res.headers.get('content-type') || '';
  if (contentType.includes('application/json')) {
    return { status: res.status, data: await res.json() };
  }
  const buf = Buffer.from(await res.arrayBuffer());
  return { status: res.status, buffer: buf, contentType };
}

test.before(async () => {
  tempDir = fs.mkdtempSync(path.join(os.tmpdir(), 'ufc-test-'));
  const dbPath = path.join(tempDir, 'ufc_test.sqlite');
  const app = createApp({ dbPath });
  server = http.createServer(app);
  await new Promise((resolve) => server.listen(0, '127.0.0.1', resolve));
  const addr = server.address();
  baseUrl = `http://127.0.0.1:${addr.port}`;

  const adminLogin = await api('/auth/login', {
    method: 'POST',
    token: null,
    body: { username: 'admin', password: 'admin123' },
  });
  assert.equal(adminLogin.status, 200);
  adminToken = adminLogin.data.token;

  const staffLogin = await api('/auth/login', {
    method: 'POST',
    token: null,
    body: { username: 'staff', password: 'staff123' },
  });
  assert.equal(staffLogin.status, 200);
  staffToken = staffLogin.data.token;
});

test.after(async () => {
  closeDatabase();
  if (server) {
    await new Promise((resolve) => server.close(resolve));
  }
  fs.rmSync(tempDir, { recursive: true, force: true });
});

test('1. Customer-specific negotiated pricing applies automatically & saves new rates', async () => {
  // Customer #2 (Bilal Crockery) has seeded negotiated price 43200 for Product #1 (standard wholesale 44500)
  const resolved = await api('/customer-prices/resolve?customerId=2&productId=1&saleMode=wholesale');
  assert.equal(resolved.status, 200);
  assert.equal(resolved.data.unitPrice, 43200);
  assert.equal(resolved.data.priceSource, 'customer_negotiated');

  // Create invoice for Bilal Crockery on Product #2 with manual override 26500 & save_negotiated_price=true
  const invRes = await api('/invoices', {
    method: 'POST',
    body: {
      customerId: 2,
      saleMode: 'wholesale',
      invoiceDate: '2026-12-01',
      paidAmount: 20000,
      items: [
        { product_id: 1, quantity: 1 }, // auto applies 43200
        { product_id: 2, quantity: 1, unit_price: 26500, save_negotiated_price: true },
      ],
    },
  });
  assert.equal(invRes.status, 201);
  assert.equal(invRes.data.items[0].unit_price_snapshot, 43200);
  assert.equal(invRes.data.items[0].price_source, 'customer_negotiated');
  assert.equal(invRes.data.grand_total, 69700);
  assert.equal(invRes.data.paid_amount, 20000);
  assert.equal(invRes.data.balance_due, 49700);
  assert.equal(invRes.data.payment_status, 'partial');

  // Future lookup for Bilal Crockery on Product #2 must now automatically return 26500!
  const nextResolved = await api('/customer-prices/resolve?customerId=2&productId=2&saleMode=wholesale');
  assert.equal(nextResolved.data.unitPrice, 26500);
  assert.equal(nextResolved.data.priceSource, 'customer_negotiated');
});

test('2. Purchase landed cost allocation & supplier partial payment ledger', async () => {
  // Product #7 currently has saleable_stock 35, landed_cost 4250
  const purRes = await api('/purchases', {
    method: 'POST',
    body: {
      supplierId: 1,
      purchaseDate: '2026-12-02',
      paidAmount: 25000,
      expenses: [
        { expense_label: 'Freight', amount: 3000 },
        { expense_label: 'Packing & Loading', amount: 2000 },
      ],
      items: [
        { product_id: 7, quantity: 10, unit_purchase_cost: 4000 }, // 40,000 + 5,000 = 45,000 => 4,500 landed/unit
      ],
    },
  });
  assert.equal(purRes.status, 201);
  assert.equal(purRes.data.subtotal, 40000);
  assert.equal(purRes.data.additional_expenses_total, 5000);
  assert.equal(purRes.data.grand_total, 45000);
  assert.equal(purRes.data.balance_due, 20000);
  assert.equal(purRes.data.items[0].unit_landed_cost, 4500);

  // Weighted avg landed cost: (35*4250 + 10*4500) / 45 = 193750 / 45 = 4305.56
  const prods = await api('/products?search=UFC-SB-001');
  assert.equal(prods.data[0].saleable_stock, 45);
  assert.equal(prods.data[0].landed_cost, 4305.56);

  // Pay remaining 20,000 to Supplier #1
  const payRes = await api('/payments', {
    method: 'POST',
    body: {
      partyType: 'supplier',
      partyId: 1,
      purchaseId: purRes.data.id,
      amount: 20000,
      paymentMethod: 'bank_transfer',
      paymentDate: '2026-12-03',
    },
  });
  assert.equal(payRes.status, 201);
  assert.equal(payRes.data.newBalance, 0);
});

test('3. Customer partial installment payment updates ledger and invoice balance', async () => {
  const stmtBefore = await api('/customers/2/statement');
  assert.equal(stmtBefore.data.closingBalance, 49700);

  const payRes = await api('/payments', {
    method: 'POST',
    body: {
      partyType: 'customer',
      partyId: 2,
      amount: 30000,
      paymentMethod: 'cash',
      paymentDate: '2026-12-04',
      notes: 'Second installment',
    },
  });
  assert.equal(payRes.status, 201);
  assert.equal(payRes.data.newBalance, 19700);

  const invs = await api('/invoices?customerId=2');
  assert.equal(invs.data[0].paid_amount, 50000);
  assert.equal(invs.data[0].balance_due, 19700);
  assert.equal(invs.data[0].payment_status, 'partial');
});

test('4. Fragile products: damaged stock excluded from saleable stock & returns handle damaged vs saleable', async () => {
  // Product #1 started with 18 saleable & 1 damaged. After selling 1 above, saleable = 17, damaged = 1.
  // Attempting to sell 18 units MUST fail even though 17 + 1 = 18!
  const failSale = await api('/invoices', {
    method: 'POST',
    body: {
      customerId: 1,
      saleMode: 'retail',
      items: [{ product_id: 1, quantity: 18 }],
    },
  });
  assert.equal(failSale.status, 400);
  assert.match(failSale.data.error, /Insufficient saleable stock/);

  // Create invoice for 2 units of Product #3 (32 saleable, 2 damaged)
  const sale = await api('/invoices', {
    method: 'POST',
    body: {
      customerId: 2,
      saleMode: 'wholesale',
      invoiceDate: '2026-12-05',
      paidAmount: 18200,
      items: [{ product_id: 3, quantity: 2 }],
    },
  });
  assert.equal(sale.status, 201);
  const invItemId = sale.data.items[0].id;

  // Return 1 as saleable and 1 as damaged!
  const ret = await api('/returns', {
    method: 'POST',
    body: {
      invoiceId: sale.data.id,
      returnDate: '2026-12-06',
      settlementMode: 'account_credit',
      items: [
        { invoice_item_id: invItemId, quantity: 1, condition: 'saleable' },
      ],
    },
  });
  assert.equal(ret.status, 201);

  const ret2 = await api('/returns', {
    method: 'POST',
    body: {
      invoiceId: sale.data.id,
      returnDate: '2026-12-06',
      settlementMode: 'account_credit',
      items: [
        { invoice_item_id: invItemId, quantity: 1, condition: 'damaged' },
      ],
    },
  });
  assert.equal(ret2.status, 201);

  const prod3 = (await api('/products?search=UFC-TC-001')).data[0];
  // Started 32 saleable, 2 damaged -> sold 2 (30 saleable) -> returned 1 saleable (31 saleable), 1 damaged (3 damaged)
  assert.equal(prod3.saleable_stock, 31);
  assert.equal(prod3.damaged_stock, 3);
});

test('5. Historical records immutability: price/cost updates do not alter completed invoices', async () => {
  const beforeInv = (await api('/invoices/1')).data;
  const originalProfit = beforeInv.total_profit_snapshot;
  const originalItemPrice = beforeInv.items[0].unit_price_snapshot;
  const originalItemCost = beforeInv.items[0].unit_landed_cost_snapshot;

  // Update Product #1 costs & prices drastically
  const upd = await api('/products/1', {
    method: 'PUT',
    body: {
      purchase_cost: 99000,
      landed_cost: 99500,
      wholesale_price: 120000,
      retail_price: 135000,
    },
  });
  assert.equal(upd.status, 200);

  const afterInv = (await api('/invoices/1')).data;
  assert.equal(afterInv.total_profit_snapshot, originalProfit);
  assert.equal(afterInv.items[0].unit_price_snapshot, originalItemPrice);
  assert.equal(afterInv.items[0].unit_landed_cost_snapshot, originalItemCost);
});

test('6. Role-based permissions protect purchase costs, profit, and admin modules from Staff', async () => {
  const staffProds = await api('/products', { token: staffToken });
  assert.equal(staffProds.status, 200);
  assert.equal(staffProds.data[0].purchase_cost, undefined);
  assert.equal(staffProds.data[0].landed_cost, undefined);

  const staffInvs = await api('/invoices/1', { token: staffToken });
  assert.equal(staffInvs.status, 200);
  assert.equal(staffInvs.data.total_profit_snapshot, undefined);
  assert.equal(staffInvs.data.total_cost_snapshot, undefined);

  const staffDash = await api('/dashboard', { token: staffToken });
  assert.equal(staffDash.status, 200);
  assert.equal(staffDash.data.salesOverview, null);
  assert.equal(staffDash.data.profitOverview, null);

  const staffPnl = await api('/profit-loss', { token: staffToken });
  assert.equal(staffPnl.status, 403);

  const staffUsers = await api('/users', { token: staffToken });
  assert.equal(staffUsers.status, 403);
});

test('7. PDF Invoices, Excel Reports & SQLite Backup/Restore work offline', async () => {
  const pdfRes = await api('/invoices/1/pdf');
  assert.equal(pdfRes.status, 200);
  assert.equal(pdfRes.buffer.subarray(0, 5).toString('utf8'), '%PDF-');

  const xlRes = await api('/reports/sales/excel');
  assert.equal(xlRes.status, 200);
  assert.equal(xlRes.buffer.subarray(0, 2).toString('utf8'), 'PK');

  const pnlPdf = await api('/reports/profit_loss/pdf');
  assert.equal(pnlPdf.status, 200);
  assert.equal(pnlPdf.buffer.subarray(0, 5).toString('utf8'), '%PDF-');

  // Backup & Restore roundtrip
  const backup = createBackup('test-snap');
  assert.ok(fs.existsSync(backup.path));

  // Mutate a setting, then restore backup and confirm original setting returns
  await api('/settings', { method: 'PUT', body: { tagline: 'TEMP CHANGED' } });
  const changed = await api('/settings');
  assert.equal(changed.data.tagline, 'TEMP CHANGED');

  const restored = restoreFromBackupFile(backup.path);
  assert.equal(restored.restored, true);

  const afterRestore = getDb().prepare("SELECT value FROM settings WHERE key = 'tagline'").get();
  assert.equal(afterRestore.value, 'Elegance for Every Home');
});
