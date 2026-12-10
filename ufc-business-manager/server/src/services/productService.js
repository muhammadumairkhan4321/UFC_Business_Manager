import { getDb } from '../db/database.js';

export function computeEan13CheckDigit(twelveDigits) {
  const digits = String(twelveDigits).replace(/\D/g, '').padStart(12, '0').slice(0, 12);
  let sum = 0;
  for (let i = 0; i < 12; i += 1) {
    const d = parseInt(digits[i], 10);
    sum += i % 2 === 0 ? d : d * 3;
  }
  const check = (10 - (sum % 10)) % 10;
  return `${digits}${check}`;
}

export function generateNextBarcode(db) {
  const prefixRow = db.prepare("SELECT value FROM settings WHERE key = 'barcode_prefix'").get();
  const prefix = (prefixRow?.value || '896400').replace(/\D/g, '').padEnd(6, '0').slice(0, 6);
  const maxRow = db.prepare('SELECT COALESCE(MAX(id), 0) + 1 as nextId FROM products').get();
  let seq = Number(maxRow.nextId);
  while (true) {
    const base12 = `${prefix}${String(100000 + seq).slice(-6)}`;
    const candidate = computeEan13CheckDigit(base12);
    const exists = db.prepare('SELECT 1 FROM products WHERE barcode = ?').get(candidate);
    if (!exists) return candidate;
    seq += 1;
  }
}

export function listCategories() {
  const db = getDb();
  return db
    .prepare(
      `SELECT c.*,
        COUNT(p.id) as product_count,
        COALESCE(SUM(p.saleable_stock), 0) as total_saleable_stock,
        COALESCE(SUM(p.damaged_stock), 0) as total_damaged_stock
       FROM categories c
       LEFT JOIN products p ON p.category_id = c.id AND p.active = 1
       GROUP BY c.id
       ORDER BY c.sort_order ASC, c.name ASC`
    )
    .all();
}

export function listProducts({ search = '', categoryId = null, onlyActive = false, lowStockOnly = false } = {}) {
  const db = getDb();
  let sql = `
    SELECT p.*, c.name as category_name,
      ROUND(p.saleable_stock * p.landed_cost, 2) as stock_cost_value,
      ROUND(p.saleable_stock * p.wholesale_price, 2) as stock_wholesale_value,
      ROUND(p.saleable_stock * p.retail_price, 2) as stock_retail_value
    FROM products p
    JOIN categories c ON c.id = p.category_id
    WHERE 1=1
  `;
  const params = [];
  if (onlyActive) {
    sql += ' AND p.active = 1';
  }
  if (categoryId) {
    sql += ' AND p.category_id = ?';
    params.push(Number(categoryId));
  }
  if (search) {
    const q = `%${search.trim()}%`;
    sql += ' AND (p.name LIKE ? OR p.sku LIKE ? OR p.barcode LIKE ? OR p.brand LIKE ?)';
    params.push(q, q, q, q);
  }
  if (lowStockOnly) {
    sql += ' AND p.saleable_stock <= p.min_stock_alert';
  }
  sql += ' ORDER BY p.name ASC';
  return db.prepare(sql).all(...params);
}

export function getProductByBarcode(barcode) {
  const db = getDb();
  return db
    .prepare(
      `SELECT p.*, c.name as category_name
       FROM products p
       JOIN categories c ON c.id = p.category_id
       WHERE p.barcode = ? OR p.sku = ?`
    )
    .get(String(barcode).trim(), String(barcode).trim());
}

export function createProduct(data, userId) {
  const db = getDb();
  const barcode = data.barcode?.trim() || generateNextBarcode(db);
  const sku =
    data.sku?.trim() ||
    `UFC-${String(Date.now()).slice(-6)}-${Math.floor(10 + Math.random() * 89)}`;

  const purchaseCost = Number(data.purchase_cost || 0);
  const landedCost = Number(data.landed_cost ?? purchaseCost);
  const initialSaleable = Number(data.saleable_stock || 0);
  const initialDamaged = Number(data.damaged_stock || 0);

  db.exec('BEGIN');
  try {
    const res = db
      .prepare(
        `INSERT INTO products (
          sku, barcode, name, category_id, brand, unit, pieces_per_unit, is_fragile,
          description, purchase_cost, landed_cost, wholesale_price, retail_price,
          saleable_stock, damaged_stock, min_stock_alert, website_sync_enabled, active
        ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 1)`
      )
      .run(
        sku,
        barcode,
        data.name.trim(),
        Number(data.category_id),
        data.brand || '',
        data.unit || 'Set',
        Number(data.pieces_per_unit || 1),
        data.is_fragile === false || data.is_fragile === 0 ? 0 : 1,
        data.description || '',
        purchaseCost,
        landedCost,
        Number(data.wholesale_price || 0),
        Number(data.retail_price || 0),
        initialSaleable,
        initialDamaged,
        Number(data.min_stock_alert ?? 5),
        data.website_sync_enabled ? 1 : 0
      );

    const productId = res.lastInsertRowid;
    if (initialSaleable > 0) {
      db.prepare(
        `INSERT INTO stock_movements (
          product_id, movement_type, quantity, stock_bucket, reference_type,
          unit_cost_snapshot, notes, created_by
        ) VALUES (?, 'adjustment_in', ?, 'saleable', 'opening_stock', ?, 'Opening saleable stock', ?)`
      ).run(productId, initialSaleable, landedCost, userId);
    }
    if (initialDamaged > 0) {
      db.prepare(
        `INSERT INTO stock_movements (
          product_id, movement_type, quantity, stock_bucket, reference_type,
          unit_cost_snapshot, notes, created_by
        ) VALUES (?, 'damage_writeoff', ?, 'damaged', 'opening_stock', ?, 'Opening damaged stock', ?)`
      ).run(productId, initialDamaged, landedCost, userId);
    }

    db.exec('COMMIT');
    return db.prepare('SELECT * FROM products WHERE id = ?').get(productId);
  } catch (err) {
    db.exec('ROLLBACK');
    throw err;
  }
}

export function adjustProductStock({ productId, bucket = 'saleable', delta, reason, userId }) {
  const db = getDb();
  const qtyDelta = Number(delta);
  if (!Number.isFinite(qtyDelta) || qtyDelta === 0) {
    throw new Error('Adjustment quantity must be non-zero');
  }
  const prod = db.prepare('SELECT * FROM products WHERE id = ?').get(productId);
  if (!prod) throw new Error('Product not found');

  db.exec('BEGIN');
  try {
    const col = bucket === 'damaged' ? 'damaged_stock' : 'saleable_stock';
    const nextQty = Number((Number(prod[col]) + qtyDelta).toFixed(2));
    if (nextQty < 0) {
      throw new Error(`Insufficient ${bucket} stock for adjustment`);
    }

    db.prepare(`UPDATE products SET ${col} = ?, updated_at = datetime('now') WHERE id = ?`).run(
      nextQty,
      productId
    );

    db.prepare(
      `INSERT INTO stock_movements (
        product_id, movement_type, quantity, stock_bucket, reference_type,
        unit_cost_snapshot, notes, created_by
      ) VALUES (?, ?, ?, ?, 'manual_adjustment', ?, ?, ?)`
    ).run(
      productId,
      qtyDelta > 0 ? 'adjustment_in' : 'adjustment_out',
      Math.abs(qtyDelta),
      bucket,
      prod.landed_cost,
      reason || 'Manual stock adjustment',
      userId
    );

    db.exec('COMMIT');
    return db.prepare('SELECT * FROM products WHERE id = ?').get(productId);
  } catch (err) {
    db.exec('ROLLBACK');
    throw err;
  }
}
