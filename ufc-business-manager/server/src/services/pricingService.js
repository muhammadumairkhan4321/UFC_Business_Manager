import { getDb } from '../db/database.js';

export function resolveCustomerProductPrice(customerId, productId, saleMode = 'retail') {
  const db = getDb();
  const product = db.prepare('SELECT * FROM products WHERE id = ?').get(productId);
  if (!product) throw new Error('Product not found');

  let customer = null;
  if (customerId) {
    customer = db.prepare('SELECT * FROM customers WHERE id = ?').get(customerId);
    const negotiated = db
      .prepare('SELECT * FROM customer_prices WHERE customer_id = ? AND product_id = ?')
      .get(customerId, productId);
    if (negotiated) {
      return {
        unitPrice: Number(negotiated.negotiated_price),
        priceSource: 'customer_negotiated',
        negotiatedNote: negotiated.notes || '',
        standardWholesale: Number(product.wholesale_price),
        standardRetail: Number(product.retail_price),
      };
    }
  }

  const effectiveMode =
    saleMode || (customer?.customer_type === 'retailer' ? 'wholesale' : 'retail');
  const unitPrice =
    effectiveMode === 'wholesale'
      ? Number(product.wholesale_price)
      : Number(product.retail_price);

  return {
    unitPrice,
    priceSource: effectiveMode === 'wholesale' ? 'wholesale' : 'retail',
    negotiatedNote: '',
    standardWholesale: Number(product.wholesale_price),
    standardRetail: Number(product.retail_price),
  };
}

export function listCustomerPrices(customerId = null) {
  const db = getDb();
  let sql = `
    SELECT cp.*,
      c.name as customer_name, c.business_name, c.customer_type,
      p.sku, p.barcode, p.name as product_name, p.wholesale_price, p.retail_price, p.landed_cost
    FROM customer_prices cp
    JOIN customers c ON c.id = cp.customer_id
    JOIN products p ON p.id = cp.product_id
    WHERE 1=1
  `;
  const params = [];
  if (customerId) {
    sql += ' AND cp.customer_id = ?';
    params.push(Number(customerId));
  }
  sql += ' ORDER BY c.name ASC, p.name ASC';
  return db.prepare(sql).all(...params);
}

export function upsertCustomerPrice({ customerId, productId, negotiatedPrice, notes = '', userId }) {
  const db = getDb();
  const price = Number(negotiatedPrice);
  if (!Number.isFinite(price) || price < 0) {
    throw new Error('Negotiated price must be a non-negative number');
  }
  const customer = db.prepare('SELECT id FROM customers WHERE id = ?').get(customerId);
  if (!customer) throw new Error('Customer not found');
  const product = db.prepare('SELECT id FROM products WHERE id = ?').get(productId);
  if (!product) throw new Error('Product not found');

  db.prepare(
    `INSERT INTO customer_prices (customer_id, product_id, negotiated_price, notes, updated_by, updated_at)
     VALUES (?, ?, ?, ?, ?, datetime('now'))
     ON CONFLICT(customer_id, product_id) DO UPDATE SET
       negotiated_price = excluded.negotiated_price,
       notes = excluded.notes,
       updated_by = excluded.updated_by,
       updated_at = datetime('now')`
  ).run(customerId, productId, price, notes, userId);

  return db
    .prepare(
      `SELECT cp.*, c.name as customer_name, p.name as product_name, p.sku
       FROM customer_prices cp
       JOIN customers c ON c.id = cp.customer_id
       JOIN products p ON p.id = cp.product_id
       WHERE cp.customer_id = ? AND cp.product_id = ?`
    )
    .get(customerId, productId);
}

export function deleteCustomerPrice(id) {
  const db = getDb();
  return db.prepare('DELETE FROM customer_prices WHERE id = ?').run(id);
}
