import express from 'express';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import multer from 'multer';
import {
  ALL_PERMISSIONS,
  getDb,
  hashPassword,
} from '../db/database.js';
import {
  authenticateUser,
  hasPermission,
  maskInvoiceFinancials,
  maskProductCosts,
  requireAuth,
  requirePermission,
  sanitizeUser,
} from '../middleware/auth.js';
import {
  adjustProductStock,
  createProduct,
  generateNextBarcode,
  getProductByBarcode,
  listCategories,
  listProducts,
} from '../services/productService.js';
import {
  deleteCustomerPrice,
  listCustomerPrices,
  resolveCustomerProductPrice,
  upsertCustomerPrice,
} from '../services/pricingService.js';
import {
  createPurchase,
  getPurchaseById,
  listPurchases,
} from '../services/purchaseService.js';
import {
  createSaleInvoice,
  getInvoiceById,
  listInvoices,
} from '../services/salesService.js';
import {
  getPartyStatement,
  postLedgerEntry,
  recordPayment,
} from '../services/ledgerService.js';
import {
  disposeDamagedLog,
  getReturnById,
  listDamageLogs,
  listReturns,
  logBrokenOrDamagedStock,
  processCustomerReturn,
} from '../services/returnsDamagesService.js';
import {
  createExpense,
  getDashboardSummary,
  getProfitAndLoss,
  listExpenses,
} from '../services/financeService.js';
import {
  generateInvoicePdfBuffer,
  generateReportExcelBuffer,
  generateReportPdfBuffer,
  getReportData,
} from '../services/reportService.js';
import {
  createBackup,
  getBackupFilePath,
  listBackups,
  restoreFromBackupFile,
} from '../services/backupService.js';
import {
  getWebsiteIntegrationStatus,
  previewWebsiteCatalogExport,
  updateWebsiteIntegrationConfig,
} from '../services/websiteSyncService.js';

const upload = multer({ dest: os.tmpdir() });

export function createApiRouter() {
  const router = express.Router();

  // ==================== AUTH & SESSION ====================
  router.post('/auth/login', (req, res) => {
    const { username, password } = req.body || {};
    const auth = authenticateUser(username, password);
    if (!auth) {
      return res.status(401).json({ error: 'Invalid username or password' });
    }
    res.json(auth);
  });

  router.post('/auth/logout', requireAuth, (req, res) => {
    getDb().prepare('DELETE FROM sessions WHERE token = ?').run(req.token);
    res.json({ success: true });
  });

  router.get('/auth/me', requireAuth, (req, res) => {
    res.json({ user: sanitizeUser(req.user) });
  });

  // Public branding & non-sensitive settings for login screen
  router.get('/branding', (_req, res) => {
    const rows = getDb()
      .prepare(
        "SELECT key, value FROM settings WHERE key IN ('company_name', 'company_short', 'tagline', 'currency_symbol', 'currency_code')"
      )
      .all();
    res.json(Object.fromEntries(rows.map((r) => [r.key, r.value])));
  });

  // ==================== DASHBOARD ====================
  router.get('/dashboard', requireAuth, requirePermission('view_dashboard'), (req, res) => {
    res.json(getDashboardSummary(req.user));
  });

  // ==================== CATEGORIES ====================
  router.get('/categories', requireAuth, (_req, res) => {
    res.json(listCategories());
  });

  router.post('/categories', requireAuth, requirePermission('manage_categories'), (req, res) => {
    try {
      const { name, description = '', sort_order = 0 } = req.body;
      if (!name?.trim()) return res.status(400).json({ error: 'Category name is required' });
      const info = getDb()
        .prepare('INSERT INTO categories (name, description, sort_order) VALUES (?, ?, ?)')
        .run(name.trim(), description, Number(sort_order || 0));
      res.status(201).json(getDb().prepare('SELECT * FROM categories WHERE id = ?').get(info.lastInsertRowid));
    } catch (err) {
      res.status(400).json({ error: err.message });
    }
  });

  router.put('/categories/:id', requireAuth, requirePermission('manage_categories'), (req, res) => {
    try {
      const { name, description = '', sort_order = 0, active = 1 } = req.body;
      getDb()
        .prepare('UPDATE categories SET name = ?, description = ?, sort_order = ?, active = ? WHERE id = ?')
        .run(name.trim(), description, Number(sort_order || 0), active ? 1 : 0, req.params.id);
      res.json(getDb().prepare('SELECT * FROM categories WHERE id = ?').get(req.params.id));
    } catch (err) {
      res.status(400).json({ error: err.message });
    }
  });

  // ==================== PRODUCTS & BARCODES ====================
  router.get('/products', requireAuth, (req, res) => {
    const rows = listProducts({
      search: req.query.search || '',
      categoryId: req.query.categoryId || null,
      onlyActive: req.query.onlyActive === '1',
      lowStockOnly: req.query.lowStockOnly === '1',
    });
    res.json(rows.map((p) => maskProductCosts(p, req.user)));
  });

  router.get('/products/next-barcode', requireAuth, (_req, res) => {
    res.json({ barcode: generateNextBarcode(getDb()) });
  });

  router.get('/products/barcode/:code', requireAuth, (req, res) => {
    const prod = getProductByBarcode(req.params.code);
    if (!prod) return res.status(404).json({ error: 'Product not found for barcode/SKU' });
    res.json(maskProductCosts(prod, req.user));
  });

  router.post('/products', requireAuth, requirePermission('manage_products'), (req, res) => {
    try {
      const created = createProduct(req.body, req.user.id);
      res.status(201).json(maskProductCosts(created, req.user));
    } catch (err) {
      res.status(400).json({ error: err.message });
    }
  });

  router.put('/products/:id', requireAuth, requirePermission('manage_products'), (req, res) => {
    try {
      const db = getDb();
      const existing = db.prepare('SELECT * FROM products WHERE id = ?').get(req.params.id);
      if (!existing) return res.status(404).json({ error: 'Product not found' });

      const b = req.body;
      const canCosts = hasPermission(req.user, 'view_costs');

      db.prepare(
        `UPDATE products SET
          sku = ?, barcode = ?, name = ?, category_id = ?, brand = ?, unit = ?,
          pieces_per_unit = ?, is_fragile = ?, description = ?,
          purchase_cost = ?, landed_cost = ?, wholesale_price = ?, retail_price = ?,
          min_stock_alert = ?, website_sync_enabled = ?, active = ?, updated_at = datetime('now')
         WHERE id = ?`
      ).run(
        b.sku?.trim() || existing.sku,
        b.barcode?.trim() || existing.barcode,
        b.name?.trim() || existing.name,
        Number(b.category_id ?? existing.category_id),
        b.brand ?? existing.brand,
        b.unit ?? existing.unit,
        Number(b.pieces_per_unit ?? existing.pieces_per_unit),
        b.is_fragile !== undefined ? (b.is_fragile ? 1 : 0) : existing.is_fragile,
        b.description ?? existing.description,
        canCosts && b.purchase_cost !== undefined ? Number(b.purchase_cost) : existing.purchase_cost,
        canCosts && b.landed_cost !== undefined ? Number(b.landed_cost) : existing.landed_cost,
        Number(b.wholesale_price ?? existing.wholesale_price),
        Number(b.retail_price ?? existing.retail_price),
        Number(b.min_stock_alert ?? existing.min_stock_alert),
        b.website_sync_enabled !== undefined
          ? b.website_sync_enabled
            ? 1
            : 0
          : existing.website_sync_enabled,
        b.active !== undefined ? (b.active ? 1 : 0) : existing.active,
        req.params.id
      );

      const updated = db.prepare('SELECT * FROM products WHERE id = ?').get(req.params.id);
      res.json(maskProductCosts(updated, req.user));
    } catch (err) {
      res.status(400).json({ error: err.message });
    }
  });

  router.post('/products/:id/adjust-stock', requireAuth, requirePermission('manage_inventory'), (req, res) => {
    try {
      const updated = adjustProductStock({
        productId: Number(req.params.id),
        bucket: req.body.bucket || 'saleable',
        delta: req.body.delta,
        reason: req.body.reason,
        userId: req.user.id,
      });
      res.json(maskProductCosts(updated, req.user));
    } catch (err) {
      res.status(400).json({ error: err.message });
    }
  });

  router.get('/stock-movements', requireAuth, (req, res) => {
    const canCosts = hasPermission(req.user, 'view_costs');
    const rows = getDb()
      .prepare(
        `SELECT sm.*, p.name as product_name, p.sku, u.full_name as user_name
         FROM stock_movements sm
         JOIN products p ON p.id = sm.product_id
         LEFT JOIN users u ON u.id = sm.created_by
         ORDER BY sm.id DESC LIMIT 200`
      )
      .all()
      .map((r) => {
        if (!canCosts) {
          const c = { ...r };
          delete c.unit_cost_snapshot;
          return c;
        }
        return r;
      });
    res.json(rows);
  });

  // ==================== SUPPLIERS & LEDGER ====================
  router.get('/suppliers', requireAuth, (_req, res) => {
    res.json(getDb().prepare('SELECT * FROM suppliers ORDER BY name ASC').all());
  });

  router.post('/suppliers', requireAuth, requirePermission('manage_suppliers'), (req, res) => {
    const db = getDb();
    try {
      const b = req.body;
      const opening = Number(b.opening_balance || 0);
      db.exec('BEGIN');
      const info = db
        .prepare(
          `INSERT INTO suppliers (name, company_name, phone, email, address, opening_balance, current_balance, notes)
           VALUES (?, ?, ?, ?, ?, ?, ?, ?)`
        )
        .run(
          b.name.trim(),
          b.company_name || '',
          b.phone || '',
          b.email || '',
          b.address || '',
          opening,
          opening,
          b.notes || ''
        );
      if (opening !== 0) {
        postLedgerEntry(db, {
          partyType: 'supplier',
          partyId: info.lastInsertRowid,
          entryDate: new Date().toISOString().slice(0, 10),
          entryType: 'opening',
          referenceNo: 'OPENING',
          description: 'Opening payable balance',
          debit: opening < 0 ? Math.abs(opening) : 0,
          credit: opening > 0 ? opening : 0,
        });
      }
      db.exec('COMMIT');
      res.status(201).json(db.prepare('SELECT * FROM suppliers WHERE id = ?').get(info.lastInsertRowid));
    } catch (err) {
      db.exec('ROLLBACK');
      res.status(400).json({ error: err.message });
    }
  });

  router.put('/suppliers/:id', requireAuth, requirePermission('manage_suppliers'), (req, res) => {
    const b = req.body;
    getDb()
      .prepare(
        `UPDATE suppliers SET name = ?, company_name = ?, phone = ?, email = ?, address = ?, notes = ?, active = ? WHERE id = ?`
      )
      .run(
        b.name.trim(),
        b.company_name || '',
        b.phone || '',
        b.email || '',
        b.address || '',
        b.notes || '',
        b.active === false ? 0 : 1,
        req.params.id
      );
    res.json(getDb().prepare('SELECT * FROM suppliers WHERE id = ?').get(req.params.id));
  });

  router.get('/suppliers/:id/statement', requireAuth, (req, res) => {
    try {
      res.json(
        getPartyStatement('supplier', Number(req.params.id), {
          fromDate: req.query.fromDate,
          toDate: req.query.toDate,
        })
      );
    } catch (err) {
      res.status(404).json({ error: err.message });
    }
  });

  // ==================== PURCHASES ====================
  router.get('/purchases', requireAuth, requirePermission('manage_purchases', 'view_costs'), (req, res) => {
    const rows = listPurchases();
    if (!hasPermission(req.user, 'view_costs')) {
      return res.json(
        rows.map((p) => ({
          id: p.id,
          purchase_number: p.purchase_number,
          supplier_name: p.supplier_name,
          purchase_date: p.purchase_date,
          payment_status: p.payment_status,
        }))
      );
    }
    res.json(rows);
  });

  router.get('/purchases/:id', requireAuth, requirePermission('manage_purchases', 'view_costs'), (req, res) => {
    const pur = getPurchaseById(req.params.id);
    if (!pur) return res.status(404).json({ error: 'Purchase not found' });
    res.json(pur);
  });

  router.post('/purchases', requireAuth, requirePermission('manage_purchases'), (req, res) => {
    try {
      const created = createPurchase({ ...req.body, userId: req.user.id });
      res.status(201).json(created);
    } catch (err) {
      res.status(400).json({ error: err.message });
    }
  });

  // ==================== CUSTOMERS / RETAILERS & CUSTOMER-WISE PRICING ====================
  router.get('/customers', requireAuth, (_req, res) => {
    res.json(getDb().prepare('SELECT * FROM customers ORDER BY id ASC').all());
  });

  router.post('/customers', requireAuth, requirePermission('manage_customers'), (req, res) => {
    const db = getDb();
    try {
      const b = req.body;
      const opening = Number(b.opening_balance || 0);
      db.exec('BEGIN');
      const info = db
        .prepare(
          `INSERT INTO customers (
            name, business_name, customer_type, phone, email, address, city,
            credit_limit, opening_balance, current_balance, notes
          ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
        )
        .run(
          b.name.trim(),
          b.business_name || '',
          b.customer_type === 'walk_in' ? 'walk_in' : 'retailer',
          b.phone || '',
          b.email || '',
          b.address || '',
          b.city || '',
          Number(b.credit_limit || 0),
          opening,
          opening,
          b.notes || ''
        );
      if (opening !== 0) {
        postLedgerEntry(db, {
          partyType: 'customer',
          partyId: info.lastInsertRowid,
          entryDate: new Date().toISOString().slice(0, 10),
          entryType: 'opening',
          referenceNo: 'OPENING',
          description: 'Opening receivable balance',
          debit: opening > 0 ? opening : 0,
          credit: opening < 0 ? Math.abs(opening) : 0,
        });
      }
      db.exec('COMMIT');
      res.status(201).json(db.prepare('SELECT * FROM customers WHERE id = ?').get(info.lastInsertRowid));
    } catch (err) {
      db.exec('ROLLBACK');
      res.status(400).json({ error: err.message });
    }
  });

  router.put('/customers/:id', requireAuth, requirePermission('manage_customers'), (req, res) => {
    const b = req.body;
    getDb()
      .prepare(
        `UPDATE customers SET
          name = ?, business_name = ?, customer_type = ?, phone = ?, email = ?,
          address = ?, city = ?, credit_limit = ?, notes = ?, active = ?
         WHERE id = ?`
      )
      .run(
        b.name.trim(),
        b.business_name || '',
        b.customer_type === 'walk_in' ? 'walk_in' : 'retailer',
        b.phone || '',
        b.email || '',
        b.address || '',
        b.city || '',
        Number(b.credit_limit || 0),
        b.notes || '',
        b.active === false ? 0 : 1,
        req.params.id
      );
    res.json(getDb().prepare('SELECT * FROM customers WHERE id = ?').get(req.params.id));
  });

  router.get('/customers/:id/statement', requireAuth, (req, res) => {
    try {
      res.json(
        getPartyStatement('customer', Number(req.params.id), {
          fromDate: req.query.fromDate,
          toDate: req.query.toDate,
        })
      );
    } catch (err) {
      res.status(404).json({ error: err.message });
    }
  });

  router.get('/customer-prices', requireAuth, (req, res) => {
    const canCosts = hasPermission(req.user, 'view_costs');
    const rows = listCustomerPrices(req.query.customerId).map((r) => {
      if (!canCosts) {
        const c = { ...r };
        delete c.landed_cost;
        return c;
      }
      return r;
    });
    res.json(rows);
  });

  router.get('/customer-prices/resolve', requireAuth, (req, res) => {
    try {
      const resolved = resolveCustomerProductPrice(
        req.query.customerId ? Number(req.query.customerId) : null,
        Number(req.query.productId),
        req.query.saleMode || 'retail'
      );
      res.json(resolved);
    } catch (err) {
      res.status(400).json({ error: err.message });
    }
  });

  router.post('/customer-prices', requireAuth, requirePermission('manage_customer_pricing'), (req, res) => {
    try {
      const saved = upsertCustomerPrice({ ...req.body, userId: req.user.id });
      res.json(saved);
    } catch (err) {
      res.status(400).json({ error: err.message });
    }
  });

  router.delete('/customer-prices/:id', requireAuth, requirePermission('manage_customer_pricing'), (req, res) => {
    deleteCustomerPrice(req.params.id);
    res.json({ success: true });
  });

  // ==================== SALES / POS & INVOICES ====================
  router.get('/invoices', requireAuth, requirePermission('view_invoices', 'pos_sell'), (req, res) => {
    const rows = listInvoices({
      search: req.query.search || '',
      customerId: req.query.customerId || null,
      paymentStatus: req.query.paymentStatus || '',
    });
    res.json(rows.map((inv) => maskInvoiceFinancials(inv, req.user)));
  });

  router.get('/invoices/:id', requireAuth, requirePermission('view_invoices', 'pos_sell'), (req, res) => {
    const inv = getInvoiceById(req.params.id);
    if (!inv) return res.status(404).json({ error: 'Invoice not found' });
    res.json(maskInvoiceFinancials(inv, req.user));
  });

  router.post('/invoices', requireAuth, requirePermission('pos_sell'), (req, res) => {
    try {
      const created = createSaleInvoice({ ...req.body, userId: req.user.id });
      res.status(201).json(maskInvoiceFinancials(created, req.user));
    } catch (err) {
      res.status(400).json({ error: err.message });
    }
  });

  router.get('/invoices/:id/pdf', requireAuth, requirePermission('view_invoices', 'pos_sell'), async (req, res) => {
    try {
      const buf = await generateInvoicePdfBuffer(req.params.id);
      res.setHeader('Content-Type', 'application/pdf');
      res.setHeader('Content-Disposition', `inline; filename="invoice-${req.params.id}.pdf"`);
      res.send(buf);
    } catch (err) {
      res.status(404).json({ error: err.message });
    }
  });

  // ==================== PAYMENTS ====================
  router.get('/payments', requireAuth, (req, res) => {
    const rows = getDb()
      .prepare(
        `SELECT p.*, COALESCE(c.name, s.name) as party_name,
          i.invoice_number, pur.purchase_number
         FROM payments p
         LEFT JOIN customers c ON c.id = p.customer_id
         LEFT JOIN suppliers s ON s.id = p.supplier_id
         LEFT JOIN invoices i ON i.id = p.invoice_id
         LEFT JOIN purchases pur ON pur.id = p.purchase_id
         ORDER BY p.payment_date DESC, p.id DESC`
      )
      .all();
    res.json(rows);
  });

  router.post('/payments', requireAuth, requirePermission('manage_payments'), (req, res) => {
    try {
      const result = recordPayment({ ...req.body, userId: req.user.id });
      res.status(201).json(result);
    } catch (err) {
      res.status(400).json({ error: err.message });
    }
  });

  // ==================== RETURNS & DAMAGED / BROKEN STOCK ====================
  router.get('/returns', requireAuth, (_req, res) => {
    res.json(listReturns());
  });

  router.get('/returns/:id', requireAuth, (req, res) => {
    const ret = getReturnById(req.params.id);
    if (!ret) return res.status(404).json({ error: 'Return not found' });
    res.json(ret);
  });

  router.post('/returns', requireAuth, requirePermission('manage_returns'), (req, res) => {
    try {
      const created = processCustomerReturn({ ...req.body, userId: req.user.id });
      res.status(201).json(created);
    } catch (err) {
      res.status(400).json({ error: err.message });
    }
  });

  router.get('/damages', requireAuth, (req, res) => {
    const canCosts = hasPermission(req.user, 'view_costs');
    const rows = listDamageLogs().map((d) => {
      if (!canCosts) {
        const clone = { ...d };
        delete clone.unit_cost_snapshot;
        delete clone.total_loss_value;
        return clone;
      }
      return d;
    });
    res.json(rows);
  });

  router.post('/damages', requireAuth, requirePermission('manage_damages'), (req, res) => {
    try {
      const created = logBrokenOrDamagedStock({ ...req.body, userId: req.user.id });
      res.status(201).json(created);
    } catch (err) {
      res.status(400).json({ error: err.message });
    }
  });

  router.post('/damages/:id/dispose', requireAuth, requirePermission('manage_damages'), (req, res) => {
    try {
      res.json(disposeDamagedLog(Number(req.params.id), req.user.id));
    } catch (err) {
      res.status(400).json({ error: err.message });
    }
  });

  // ==================== EXPENSES & PROFIT/LOSS ====================
  router.get('/expenses', requireAuth, requirePermission('manage_expenses', 'view_profit', 'view_reports'), (req, res) => {
    res.json(
      listExpenses({
        fromDate: req.query.fromDate,
        toDate: req.query.toDate,
        category: req.query.category,
      })
    );
  });

  router.post('/expenses', requireAuth, requirePermission('manage_expenses'), (req, res) => {
    try {
      const created = createExpense({ ...req.body, userId: req.user.id });
      res.status(201).json(created);
    } catch (err) {
      res.status(400).json({ error: err.message });
    }
  });

  router.get('/profit-loss', requireAuth, requirePermission('view_profit'), (req, res) => {
    res.json(
      getProfitAndLoss({
        fromDate: req.query.fromDate,
        toDate: req.query.toDate,
      })
    );
  });

  // ==================== REPORTS (JSON / PDF / EXCEL) ====================
  router.get('/reports/:type', requireAuth, requirePermission('view_reports', 'view_profit'), (req, res) => {
    try {
      const data = getReportData(req.params.type, req.query, req.user);
      res.json(data);
    } catch (err) {
      res.status(400).json({ error: err.message });
    }
  });

  router.get('/reports/:type/pdf', requireAuth, requirePermission('view_reports', 'view_profit'), async (req, res) => {
    try {
      const buf = await generateReportPdfBuffer(req.params.type, req.query, req.user);
      res.setHeader('Content-Type', 'application/pdf');
      res.setHeader('Content-Disposition', `inline; filename="ufc-${req.params.type}-report.pdf"`);
      res.send(buf);
    } catch (err) {
      res.status(400).json({ error: err.message });
    }
  });

  router.get('/reports/:type/excel', requireAuth, requirePermission('view_reports', 'view_profit'), async (req, res) => {
    try {
      const buf = await generateReportExcelBuffer(req.params.type, req.query, req.user);
      res.setHeader(
        'Content-Type',
        'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet'
      );
      res.setHeader('Content-Disposition', `attachment; filename="ufc-${req.params.type}-report.xlsx"`);
      res.send(Buffer.from(buf));
    } catch (err) {
      res.status(400).json({ error: err.message });
    }
  });

  // ==================== USERS & PERMISSIONS ====================
  router.get('/users/permissions-catalog', requireAuth, (_req, res) => {
    res.json(ALL_PERMISSIONS);
  });

  router.get('/users', requireAuth, requirePermission('manage_users'), (_req, res) => {
    const users = getDb().prepare('SELECT * FROM users ORDER BY id ASC').all();
    res.json(users.map(sanitizeUser));
  });

  router.post('/users', requireAuth, requirePermission('manage_users'), (req, res) => {
    try {
      const { username, full_name, password, role = 'staff', permissions = [], phone = '' } = req.body;
      if (!username?.trim() || !password) {
        return res.status(400).json({ error: 'Username and password are required' });
      }
      const perms = role === 'admin' ? ALL_PERMISSIONS : permissions;
      const info = getDb()
        .prepare(
          `INSERT INTO users (username, full_name, password_hash, role, permissions_json, phone, active)
           VALUES (?, ?, ?, ?, ?, ?, 1)`
        )
        .run(
          username.trim(),
          full_name?.trim() || username.trim(),
          hashPassword(password),
          role === 'admin' ? 'admin' : 'staff',
          JSON.stringify(perms),
          phone
        );
      const user = getDb().prepare('SELECT * FROM users WHERE id = ?').get(info.lastInsertRowid);
      res.status(201).json(sanitizeUser(user));
    } catch (err) {
      res.status(400).json({ error: err.message });
    }
  });

  router.put('/users/:id', requireAuth, requirePermission('manage_users'), (req, res) => {
    try {
      const db = getDb();
      const existing = db.prepare('SELECT * FROM users WHERE id = ?').get(req.params.id);
      if (!existing) return res.status(404).json({ error: 'User not found' });

      const { full_name, role, permissions, phone, active, password } = req.body;
      const nextRole = role ? (role === 'admin' ? 'admin' : 'staff') : existing.role;
      const nextPerms =
        nextRole === 'admin'
          ? JSON.stringify(ALL_PERMISSIONS)
          : permissions !== undefined
            ? JSON.stringify(permissions)
            : existing.permissions_json;
      const nextHash = password ? hashPassword(password) : existing.password_hash;

      db.prepare(
        `UPDATE users SET full_name = ?, role = ?, permissions_json = ?, phone = ?, active = ?, password_hash = ?
         WHERE id = ?`
      ).run(
        full_name ?? existing.full_name,
        nextRole,
        nextPerms,
        phone ?? existing.phone,
        active !== undefined ? (active ? 1 : 0) : existing.active,
        nextHash,
        req.params.id
      );

      res.json(sanitizeUser(db.prepare('SELECT * FROM users WHERE id = ?').get(req.params.id)));
    } catch (err) {
      res.status(400).json({ error: err.message });
    }
  });

  // ==================== SETTINGS ====================
  router.get('/settings', requireAuth, (_req, res) => {
    const rows = getDb().prepare('SELECT key, value FROM settings').all();
    res.json(Object.fromEntries(rows.map((r) => [r.key, r.value])));
  });

  router.put('/settings', requireAuth, requirePermission('manage_settings'), (req, res) => {
    const db = getDb();
    const upsert = db.prepare('INSERT OR REPLACE INTO settings (key, value) VALUES (?, ?)');
    for (const [k, v] of Object.entries(req.body || {})) {
      upsert.run(k, String(v ?? ''));
    }
    const rows = db.prepare('SELECT key, value FROM settings').all();
    res.json(Object.fromEntries(rows.map((r) => [r.key, r.value])));
  });

  // ==================== BACKUP & RECOVERY ====================
  router.get('/backups', requireAuth, requirePermission('manage_backups'), (_req, res) => {
    res.json(listBackups());
  });

  router.post('/backups', requireAuth, requirePermission('manage_backups'), (req, res) => {
    try {
      res.status(201).json(createBackup(req.body?.label || 'manual'));
    } catch (err) {
      res.status(400).json({ error: err.message });
    }
  });

  router.get('/backups/:filename/download', requireAuth, requirePermission('manage_backups'), (req, res) => {
    try {
      const fullPath = getBackupFilePath(req.params.filename);
      res.download(fullPath, path.basename(fullPath));
    } catch (err) {
      res.status(404).json({ error: err.message });
    }
  });

  router.post('/backups/:filename/restore', requireAuth, requirePermission('manage_backups'), (req, res) => {
    try {
      const fullPath = getBackupFilePath(req.params.filename);
      res.json(restoreFromBackupFile(fullPath));
    } catch (err) {
      res.status(400).json({ error: err.message });
    }
  });

  router.post('/backups/upload-restore', requireAuth, requirePermission('manage_backups'), upload.single('backup'), (req, res) => {
    try {
      if (!req.file) return res.status(400).json({ error: 'No backup file uploaded' });
      const result = restoreFromBackupFile(req.file.path);
      fs.unlink(req.file.path, () => {});
      res.json(result);
    } catch (err) {
      if (req.file) fs.unlink(req.file.path, () => {});
      res.status(400).json({ error: err.message });
    }
  });

  // ==================== FUTURE WEBSITE INTEGRATION ====================
  router.get('/website-sync', requireAuth, requirePermission('manage_website_sync', 'manage_settings'), (_req, res) => {
    res.json(getWebsiteIntegrationStatus());
  });

  router.put('/website-sync', requireAuth, requirePermission('manage_website_sync', 'manage_settings'), (req, res) => {
    res.json(updateWebsiteIntegrationConfig(req.body || {}));
  });

  router.post('/website-sync/preview', requireAuth, requirePermission('manage_website_sync', 'manage_settings'), (_req, res) => {
    res.json(previewWebsiteCatalogExport());
  });

  return router;
}
