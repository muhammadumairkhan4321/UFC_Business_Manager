import { DatabaseSync } from 'node:sqlite';
import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import { fileURLToPath } from 'node:url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
export const SERVER_ROOT = path.resolve(__dirname, '..', '..');
export const DEFAULT_DATA_DIR = path.join(SERVER_ROOT, 'data');
export const DEFAULT_BACKUP_DIR = path.join(SERVER_ROOT, 'backups');

export const ALL_PERMISSIONS = [
  'view_dashboard',
  'view_sales_overview',
  'view_profit',
  'view_costs',
  'pos_sell',
  'manage_products',
  'manage_categories',
  'manage_barcodes',
  'manage_suppliers',
  'manage_purchases',
  'manage_inventory',
  'manage_customers',
  'manage_customer_pricing',
  'view_invoices',
  'manage_payments',
  'manage_returns',
  'manage_damages',
  'manage_expenses',
  'view_reports',
  'manage_users',
  'manage_settings',
  'manage_backups',
  'manage_website_sync',
];

export const DEFAULT_STAFF_PERMISSIONS = [
  'view_dashboard',
  'pos_sell',
  'view_invoices',
  'manage_customers',
  'manage_barcodes',
  'manage_returns',
];

export function hashPassword(password, existingSalt = null) {
  const salt = existingSalt || crypto.randomBytes(16).toString('hex');
  const derived = crypto.scryptSync(password, salt, 64).toString('hex');
  return `${salt}:${derived}`;
}

export function verifyPassword(password, storedHash) {
  const [salt, hash] = String(storedHash || '').split(':');
  if (!salt || !hash) return false;
  const derived = crypto.scryptSync(password, salt, 64).toString('hex');
  return crypto.timingSafeEqual(Buffer.from(hash, 'hex'), Buffer.from(derived, 'hex'));
}

let activeDb = null;
let activeDbPath = null;

export function getDbPath() {
  return activeDbPath;
}

export function initDatabase(dbPath = null) {
  const resolvedPath =
    dbPath || process.env.UFC_DB_PATH || path.join(DEFAULT_DATA_DIR, 'ufc_business.sqlite');

  if (resolvedPath !== ':memory:') {
    fs.mkdirSync(path.dirname(resolvedPath), { recursive: true });
    fs.mkdirSync(DEFAULT_BACKUP_DIR, { recursive: true });
  }

  if (activeDb) {
    try {
      activeDb.close();
    } catch {
      // ignore close errors on re-init
    }
  }

  const db = new DatabaseSync(resolvedPath);
  db.exec('PRAGMA foreign_keys = ON;');
  if (resolvedPath !== ':memory:') {
    db.exec('PRAGMA journal_mode = WAL;');
  }

  createSchema(db);
  seedDefaults(db);

  activeDb = db;
  activeDbPath = resolvedPath;
  return db;
}

export function getDb() {
  if (!activeDb) {
    return initDatabase();
  }
  return activeDb;
}

export function closeDatabase() {
  if (activeDb) {
    activeDb.close();
    activeDb = null;
  }
}

function createSchema(db) {
  db.exec(`
    CREATE TABLE IF NOT EXISTS users (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      username TEXT NOT NULL UNIQUE,
      full_name TEXT NOT NULL,
      password_hash TEXT NOT NULL,
      role TEXT NOT NULL CHECK(role IN ('admin', 'staff')),
      permissions_json TEXT NOT NULL DEFAULT '[]',
      phone TEXT DEFAULT '',
      active INTEGER NOT NULL DEFAULT 1,
      created_at TEXT NOT NULL DEFAULT (datetime('now'))
    );

    CREATE TABLE IF NOT EXISTS sessions (
      token TEXT PRIMARY KEY,
      user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
      expires_at TEXT NOT NULL,
      created_at TEXT NOT NULL DEFAULT (datetime('now'))
    );

    CREATE TABLE IF NOT EXISTS categories (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      name TEXT NOT NULL UNIQUE,
      description TEXT DEFAULT '',
      sort_order INTEGER NOT NULL DEFAULT 0,
      active INTEGER NOT NULL DEFAULT 1,
      created_at TEXT NOT NULL DEFAULT (datetime('now'))
    );

    CREATE TABLE IF NOT EXISTS products (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      sku TEXT NOT NULL UNIQUE,
      barcode TEXT NOT NULL UNIQUE,
      name TEXT NOT NULL,
      category_id INTEGER NOT NULL REFERENCES categories(id),
      brand TEXT DEFAULT '',
      unit TEXT NOT NULL DEFAULT 'Set',
      pieces_per_unit INTEGER NOT NULL DEFAULT 1,
      is_fragile INTEGER NOT NULL DEFAULT 1,
      description TEXT DEFAULT '',
      purchase_cost REAL NOT NULL DEFAULT 0,
      landed_cost REAL NOT NULL DEFAULT 0,
      wholesale_price REAL NOT NULL DEFAULT 0,
      retail_price REAL NOT NULL DEFAULT 0,
      saleable_stock REAL NOT NULL DEFAULT 0,
      damaged_stock REAL NOT NULL DEFAULT 0,
      min_stock_alert REAL NOT NULL DEFAULT 5,
      website_sync_enabled INTEGER NOT NULL DEFAULT 0,
      active INTEGER NOT NULL DEFAULT 1,
      created_at TEXT NOT NULL DEFAULT (datetime('now')),
      updated_at TEXT NOT NULL DEFAULT (datetime('now'))
    );

    CREATE TABLE IF NOT EXISTS stock_movements (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      product_id INTEGER NOT NULL REFERENCES products(id),
      movement_type TEXT NOT NULL,
      quantity REAL NOT NULL,
      stock_bucket TEXT NOT NULL CHECK(stock_bucket IN ('saleable', 'damaged')),
      reference_type TEXT DEFAULT '',
      reference_id INTEGER,
      unit_cost_snapshot REAL NOT NULL DEFAULT 0,
      notes TEXT DEFAULT '',
      created_by INTEGER REFERENCES users(id),
      created_at TEXT NOT NULL DEFAULT (datetime('now'))
    );

    CREATE TABLE IF NOT EXISTS suppliers (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      name TEXT NOT NULL,
      company_name TEXT DEFAULT '',
      phone TEXT DEFAULT '',
      email TEXT DEFAULT '',
      address TEXT DEFAULT '',
      opening_balance REAL NOT NULL DEFAULT 0,
      current_balance REAL NOT NULL DEFAULT 0,
      notes TEXT DEFAULT '',
      active INTEGER NOT NULL DEFAULT 1,
      created_at TEXT NOT NULL DEFAULT (datetime('now'))
    );

    CREATE TABLE IF NOT EXISTS purchases (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      purchase_number TEXT NOT NULL UNIQUE,
      supplier_id INTEGER NOT NULL REFERENCES suppliers(id),
      purchase_date TEXT NOT NULL,
      subtotal REAL NOT NULL DEFAULT 0,
      additional_expenses_total REAL NOT NULL DEFAULT 0,
      grand_total REAL NOT NULL DEFAULT 0,
      paid_amount REAL NOT NULL DEFAULT 0,
      balance_due REAL NOT NULL DEFAULT 0,
      payment_status TEXT NOT NULL CHECK(payment_status IN ('paid', 'partial', 'unpaid')),
      notes TEXT DEFAULT '',
      created_by INTEGER REFERENCES users(id),
      created_at TEXT NOT NULL DEFAULT (datetime('now'))
    );

    CREATE TABLE IF NOT EXISTS purchase_items (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      purchase_id INTEGER NOT NULL REFERENCES purchases(id) ON DELETE CASCADE,
      product_id INTEGER NOT NULL REFERENCES products(id),
      quantity REAL NOT NULL,
      unit_purchase_cost REAL NOT NULL,
      allocated_expense_per_unit REAL NOT NULL DEFAULT 0,
      unit_landed_cost REAL NOT NULL,
      line_total REAL NOT NULL
    );

    CREATE TABLE IF NOT EXISTS purchase_expenses (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      purchase_id INTEGER NOT NULL REFERENCES purchases(id) ON DELETE CASCADE,
      expense_label TEXT NOT NULL,
      amount REAL NOT NULL
    );

    CREATE TABLE IF NOT EXISTS customers (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      name TEXT NOT NULL,
      business_name TEXT DEFAULT '',
      customer_type TEXT NOT NULL CHECK(customer_type IN ('retailer', 'walk_in')),
      phone TEXT DEFAULT '',
      email TEXT DEFAULT '',
      address TEXT DEFAULT '',
      city TEXT DEFAULT '',
      credit_limit REAL NOT NULL DEFAULT 0,
      opening_balance REAL NOT NULL DEFAULT 0,
      current_balance REAL NOT NULL DEFAULT 0,
      notes TEXT DEFAULT '',
      active INTEGER NOT NULL DEFAULT 1,
      created_at TEXT NOT NULL DEFAULT (datetime('now'))
    );

    CREATE TABLE IF NOT EXISTS customer_prices (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      customer_id INTEGER NOT NULL REFERENCES customers(id) ON DELETE CASCADE,
      product_id INTEGER NOT NULL REFERENCES products(id) ON DELETE CASCADE,
      negotiated_price REAL NOT NULL,
      notes TEXT DEFAULT '',
      updated_by INTEGER REFERENCES users(id),
      updated_at TEXT NOT NULL DEFAULT (datetime('now')),
      UNIQUE(customer_id, product_id)
    );

    CREATE TABLE IF NOT EXISTS invoices (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      invoice_number TEXT NOT NULL UNIQUE,
      customer_id INTEGER REFERENCES customers(id),
      customer_name_snapshot TEXT NOT NULL,
      sale_mode TEXT NOT NULL CHECK(sale_mode IN ('wholesale', 'retail')),
      invoice_date TEXT NOT NULL,
      subtotal REAL NOT NULL DEFAULT 0,
      discount_amount REAL NOT NULL DEFAULT 0,
      tax_amount REAL NOT NULL DEFAULT 0,
      delivery_charges REAL NOT NULL DEFAULT 0,
      grand_total REAL NOT NULL DEFAULT 0,
      paid_amount REAL NOT NULL DEFAULT 0,
      balance_due REAL NOT NULL DEFAULT 0,
      returned_amount REAL NOT NULL DEFAULT 0,
      payment_status TEXT NOT NULL CHECK(payment_status IN ('paid', 'partial', 'unpaid')),
      status TEXT NOT NULL DEFAULT 'completed' CHECK(status IN ('completed', 'partially_returned', 'returned', 'cancelled')),
      total_cost_snapshot REAL NOT NULL DEFAULT 0,
      total_profit_snapshot REAL NOT NULL DEFAULT 0,
      notes TEXT DEFAULT '',
      created_by INTEGER REFERENCES users(id),
      created_at TEXT NOT NULL DEFAULT (datetime('now'))
    );

    CREATE TABLE IF NOT EXISTS invoice_items (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      invoice_id INTEGER NOT NULL REFERENCES invoices(id) ON DELETE CASCADE,
      product_id INTEGER NOT NULL REFERENCES products(id),
      product_name_snapshot TEXT NOT NULL,
      sku_snapshot TEXT NOT NULL,
      barcode_snapshot TEXT NOT NULL,
      quantity REAL NOT NULL,
      returned_quantity REAL NOT NULL DEFAULT 0,
      unit_price_snapshot REAL NOT NULL,
      price_source TEXT NOT NULL,
      unit_purchase_cost_snapshot REAL NOT NULL DEFAULT 0,
      unit_landed_cost_snapshot REAL NOT NULL DEFAULT 0,
      line_total REAL NOT NULL,
      line_cost_snapshot REAL NOT NULL DEFAULT 0,
      line_profit_snapshot REAL NOT NULL DEFAULT 0
    );

    CREATE TABLE IF NOT EXISTS payments (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      payment_number TEXT NOT NULL UNIQUE,
      party_type TEXT NOT NULL CHECK(party_type IN ('customer', 'supplier')),
      customer_id INTEGER REFERENCES customers(id),
      supplier_id INTEGER REFERENCES suppliers(id),
      invoice_id INTEGER REFERENCES invoices(id),
      purchase_id INTEGER REFERENCES purchases(id),
      amount REAL NOT NULL,
      payment_method TEXT NOT NULL,
      reference_no TEXT DEFAULT '',
      payment_date TEXT NOT NULL,
      notes TEXT DEFAULT '',
      created_by INTEGER REFERENCES users(id),
      created_at TEXT NOT NULL DEFAULT (datetime('now'))
    );

    CREATE TABLE IF NOT EXISTS ledger_entries (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      party_type TEXT NOT NULL CHECK(party_type IN ('customer', 'supplier')),
      customer_id INTEGER REFERENCES customers(id),
      supplier_id INTEGER REFERENCES suppliers(id),
      entry_date TEXT NOT NULL,
      entry_type TEXT NOT NULL,
      reference_no TEXT DEFAULT '',
      description TEXT NOT NULL,
      debit REAL NOT NULL DEFAULT 0,
      credit REAL NOT NULL DEFAULT 0,
      running_balance REAL NOT NULL DEFAULT 0,
      created_at TEXT NOT NULL DEFAULT (datetime('now'))
    );

    CREATE TABLE IF NOT EXISTS returns (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      return_number TEXT NOT NULL UNIQUE,
      return_type TEXT NOT NULL CHECK(return_type IN ('customer_return', 'supplier_return')),
      invoice_id INTEGER REFERENCES invoices(id),
      customer_id INTEGER REFERENCES customers(id),
      supplier_id INTEGER REFERENCES suppliers(id),
      return_date TEXT NOT NULL,
      total_refund_amount REAL NOT NULL DEFAULT 0,
      settlement_mode TEXT NOT NULL CHECK(settlement_mode IN ('account_credit', 'cash_refund', 'exchange')),
      exchange_invoice_id INTEGER REFERENCES invoices(id),
      notes TEXT DEFAULT '',
      created_by INTEGER REFERENCES users(id),
      created_at TEXT NOT NULL DEFAULT (datetime('now'))
    );

    CREATE TABLE IF NOT EXISTS return_items (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      return_id INTEGER NOT NULL REFERENCES returns(id) ON DELETE CASCADE,
      invoice_item_id INTEGER REFERENCES invoice_items(id),
      product_id INTEGER NOT NULL REFERENCES products(id),
      quantity REAL NOT NULL,
      unit_price_snapshot REAL NOT NULL,
      unit_cost_snapshot REAL NOT NULL DEFAULT 0,
      condition TEXT NOT NULL CHECK(condition IN ('saleable', 'damaged')),
      line_amount REAL NOT NULL
    );

    CREATE TABLE IF NOT EXISTS damage_logs (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      product_id INTEGER NOT NULL REFERENCES products(id),
      quantity REAL NOT NULL,
      source TEXT NOT NULL CHECK(source IN ('warehouse', 'showroom', 'transit', 'customer_return')),
      reason TEXT NOT NULL,
      unit_cost_snapshot REAL NOT NULL DEFAULT 0,
      total_loss_value REAL NOT NULL DEFAULT 0,
      status TEXT NOT NULL DEFAULT 'logged' CHECK(status IN ('logged', 'disposed')),
      logged_date TEXT NOT NULL,
      created_by INTEGER REFERENCES users(id),
      created_at TEXT NOT NULL DEFAULT (datetime('now'))
    );

    CREATE TABLE IF NOT EXISTS expenses (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      expense_number TEXT NOT NULL UNIQUE,
      category TEXT NOT NULL,
      title TEXT NOT NULL,
      amount REAL NOT NULL,
      expense_date TEXT NOT NULL,
      payment_method TEXT NOT NULL DEFAULT 'cash',
      notes TEXT DEFAULT '',
      created_by INTEGER REFERENCES users(id),
      created_at TEXT NOT NULL DEFAULT (datetime('now'))
    );

    CREATE TABLE IF NOT EXISTS settings (
      key TEXT PRIMARY KEY,
      value TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS website_sync_logs (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      event_type TEXT NOT NULL,
      payload_summary TEXT NOT NULL,
      status TEXT NOT NULL,
      created_at TEXT NOT NULL DEFAULT (datetime('now'))
    );
  `);
}

function seedDefaults(db) {
  const userCount = db.prepare('SELECT COUNT(*) as c FROM users').get().c;
  if (userCount === 0) {
    const insertUser = db.prepare(`
      INSERT INTO users (username, full_name, password_hash, role, permissions_json, phone, active)
      VALUES (?, ?, ?, ?, ?, ?, 1)
    `);
    insertUser.run(
      'admin',
      'Umair (Administrator)',
      hashPassword('admin123'),
      'admin',
      JSON.stringify(ALL_PERMISSIONS),
      '+92-300-0000001'
    );
    insertUser.run(
      'staff',
      'Showroom Sales Staff',
      hashPassword('staff123'),
      'staff',
      JSON.stringify(DEFAULT_STAFF_PERMISSIONS),
      '+92-300-0000002'
    );
  }

  const defaultSettings = {
    company_name: 'UMAIR FOREIGN CROCKERY',
    company_short: 'UFC',
    tagline: 'Elegance for Every Home',
    phone: '+92-300-1234567',
    email: 'sales@umairforeigncrockery.com',
    address: 'Main Crockery Wholesale Market, Shah Alam / Hall Road, Lahore',
    currency_symbol: 'Rs.',
    currency_code: 'PKR',
    default_tax_rate: '0',
    invoice_footer: 'Thank you for choosing Umair Foreign Crockery — Elegance for Every Home. Fragile goods checked at delivery.',
    barcode_prefix: '896400',
    low_stock_threshold: '5',
    website_sync_enabled: '0',
    website_api_url: '',
    website_api_key: 'ufc_live_offline_ready_key',
    website_webhook_url: '',
  };
  const upsertSetting = db.prepare('INSERT OR IGNORE INTO settings (key, value) VALUES (?, ?)');
  for (const [k, v] of Object.entries(defaultSettings)) {
    upsertSetting.run(k, v);
  }

  const catCount = db.prepare('SELECT COUNT(*) as c FROM categories').get().c;
  if (catCount === 0) {
    const categories = [
      ['Dinner Sets', 'Bone china, porcelain & gold-rimmed royal dinnerware sets', 1],
      ['Tea & Coffee Sets', 'Fine porcelain teapots, cups, saucers & espresso collections', 2],
      ['Glassware & Crystal', 'Crystal wine glasses, water goblets, tumblers & decanters', 3],
      ['Cutlery & Flatware', 'Royal gold-plated and stainless steel cutlery sets', 4],
      ['Cookware & Pots', 'Granite, ceramic & stainless cookware pots and casseroles', 5],
      ['Serving Bowls & Trays', 'Banquet platters, chafing dishes & serving bowls', 6],
    ];
    const insCat = db.prepare('INSERT INTO categories (name, description, sort_order) VALUES (?, ?, ?)');
    for (const c of categories) insCat.run(...c);

    // Seed sample realistic crockery catalog, suppliers & retailers so first launch is immediately productive
    const insProd = db.prepare(`
      INSERT INTO products (
        sku, barcode, name, category_id, brand, unit, pieces_per_unit, is_fragile,
        description, purchase_cost, landed_cost, wholesale_price, retail_price,
        saleable_stock, damaged_stock, min_stock_alert, website_sync_enabled
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
    `);
    const sampleProducts = [
      ['UFC-DS-001', '8964001000014', 'Royal Gold Rim Bone China Dinner Set (72 Pcs)', 1, 'Noritake Royal', 'Set', 72, 1, 'Ivory porcelain with 24K gold floral border', 34000, 36500, 44500, 52000, 18, 1, 5, 1],
      ['UFC-DS-002', '8964001000021', 'Imperial White Rose Dinner Set (48 Pcs)', 1, 'Royal Albert Style', 'Set', 48, 1, 'Pure white embossed porcelain with gold trim', 21000, 22400, 27500, 32500, 24, 0, 5, 1],
      ['UFC-TC-001', '8964001000038', 'Gold Floral Tea & Coffee Set (15 Pcs)', 2, 'Ottoman Gold', 'Set', 15, 1, 'Teapot, sugar pot, creamer & 6 cups/saucers', 6800, 7400, 9500, 11800, 32, 2, 8, 1],
      ['UFC-GL-001', '8964001000045', 'Bohemia Crystal Gold-Edge Goblet Set (6 Pcs)', 3, 'Bohemia Crystal', 'Box', 6, 1, 'Hand-blown lead-free crystal stemware', 4200, 4600, 5900, 7200, 40, 1, 10, 1],
      ['UFC-CT-001', '8964001000052', '24K Gold-Finish Stainless Cutlery Chest (24 Pcs)', 4, 'Solingen Luxury', 'Set', 24, 0, 'Mirror-finish royal gold 18/10 flatware', 5500, 5900, 7600, 9200, 28, 0, 6, 1],
      ['UFC-CK-001', '8964001000069', 'Luxury Black Marble Granite Cookware Set (10 Pcs)', 5, 'Swiss Heritage', 'Set', 10, 0, 'Die-cast non-stick pots with gold-knob lids', 16500, 17900, 22500, 26800, 14, 0, 4, 1],
      ['UFC-SB-001', '8964001000076', 'Gold-Bordered Porcelain Soup & Serving Bowls (6 Pcs)', 6, 'Versailles Porcelain', 'Set', 6, 1, 'Deep banquet bowls with floral filigree', 3900, 4250, 5500, 6800, 35, 0, 8, 1],
    ];
    for (const p of sampleProducts) insProd.run(...p);

    // Suppliers
    const insSup = db.prepare(`
      INSERT INTO suppliers (name, company_name, phone, email, address, opening_balance, current_balance, notes)
      VALUES (?, ?, ?, ?, ?, ?, ?, ?)
    `);
    insSup.run('Haji Tariq Imports', 'Tariq Foreign Crockery Importers', '+92-321-4455667', 'imports@tariqcrockery.pk', 'Port Qasim Warehouse / Bolton Market, Karachi', 0, 0, 'Primary porcelain & dinnerware container importer');
    insSup.run('Al-Noor Crystal Traders', 'Al-Noor Glass & Cutlery Co.', '+92-333-8877665', 'sales@alnoorcrystal.pk', 'Shah Alam Market, Lahore', 0, 0, 'Bohemia glassware & Solingen flatware supplier');

    // Customers (Walk-in + Wholesalers/Retailers)
    const insCust = db.prepare(`
      INSERT INTO customers (name, business_name, customer_type, phone, email, address, city, credit_limit, opening_balance, current_balance, notes)
      VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
    `);
    insCust.run('Walk-In Retail Customer', 'Direct Showroom Sale', 'walk_in', '', '', 'Showroom Counter', 'Lahore', 0, 0, 0, 'Default cash/counter customer');
    insCust.run('Bilal Crockery House', 'Bilal Crockery & Gifts', 'retailer', '+92-300-7788991', 'bilal@crockeryhouse.pk', 'Main Bazar, Gulberg', 'Lahore', 500000, 0, 0, 'Regular wholesale retailer — negotiated rates applied');
    insCust.run('Rehman Home Store', 'Rehman Supermart & Crockery', 'retailer', '+92-322-9988771', 'rehman@homestore.pk', 'D-Ground Commercial', 'Faisalabad', 750000, 0, 0, 'Bulk wedding dinner-set dealer');

    // Negotiated Customer-Specific Prices
    const insCp = db.prepare(`
      INSERT INTO customer_prices (customer_id, product_id, negotiated_price, notes, updated_by)
      VALUES (?, ?, ?, ?, 1)
    `);
    insCp.run(2, 1, 43200, 'Agreed wholesale carton rate for Bilal Crockery');
    insCp.run(2, 3, 9100, 'Tea set loyalty rate');
    insCp.run(3, 1, 42800, 'Bulk order commitment rate for Faisalabad');
  }
}

export function generateDocNumber(db, table, column, prefix) {
  const year = new Date().getFullYear();
  const likePattern = `${prefix}-${year}-%`;
  const row = db
    .prepare(`SELECT ${column} as num FROM ${table} WHERE ${column} LIKE ? ORDER BY id DESC LIMIT 1`)
    .get(likePattern);
  let seq = 1;
  if (row?.num) {
    const parts = row.num.split('-');
    const last = parseInt(parts[parts.length - 1], 10);
    if (!Number.isNaN(last)) seq = last + 1;
  }
  return `${prefix}-${year}-${String(seq).padStart(4, '0')}`;
}
