import crypto from 'node:crypto';
import { getDb } from '../db/database.js';

export function getWebsiteIntegrationStatus() {
  const db = getDb();
  const settingsRows = db
    .prepare(
      "SELECT key, value FROM settings WHERE key IN ('website_sync_enabled', 'website_api_url', 'website_api_key', 'website_webhook_url')"
    )
    .all();
  const cfg = Object.fromEntries(settingsRows.map((r) => [r.key, r.value]));

  const syncEligibleCount = db
    .prepare('SELECT COUNT(*) as c FROM products WHERE active = 1 AND website_sync_enabled = 1')
    .get().c;
  const totalActiveProducts = db
    .prepare('SELECT COUNT(*) as c FROM products WHERE active = 1')
    .get().c;
  const recentLogs = db
    .prepare('SELECT * FROM website_sync_logs ORDER BY id DESC LIMIT 20')
    .all();

  return {
    enabled: cfg.website_sync_enabled === '1',
    apiUrl: cfg.website_api_url || '',
    apiKey: cfg.website_api_key || '',
    webhookUrl: cfg.website_webhook_url || '',
    syncEligibleProducts: syncEligibleCount,
    totalActiveProducts,
    recentLogs,
  };
}

export function updateWebsiteIntegrationConfig({ enabled, apiUrl, webhookUrl, regenerateKey }) {
  const db = getDb();
  const upsert = db.prepare('INSERT OR REPLACE INTO settings (key, value) VALUES (?, ?)');
  if (enabled !== undefined) upsert.run('website_sync_enabled', enabled ? '1' : '0');
  if (apiUrl !== undefined) upsert.run('website_api_url', String(apiUrl || '').trim());
  if (webhookUrl !== undefined) upsert.run('website_webhook_url', String(webhookUrl || '').trim());
  if (regenerateKey) {
    const newKey = `ufc_live_${crypto.randomBytes(16).toString('hex')}`;
    upsert.run('website_api_key', newKey);
  }
  return getWebsiteIntegrationStatus();
}

export function previewWebsiteCatalogExport() {
  const db = getDb();
  const products = db
    .prepare(
      `SELECT p.id, p.sku, p.barcode, p.name, c.name as category, p.brand, p.unit,
        p.pieces_per_unit, p.is_fragile, p.description, p.retail_price,
        p.saleable_stock as available_stock
       FROM products p
       JOIN categories c ON c.id = p.category_id
       WHERE p.active = 1 AND p.website_sync_enabled = 1
       ORDER BY c.sort_order ASC, p.name ASC`
    )
    .all();

  db.prepare(
    `INSERT INTO website_sync_logs (event_type, payload_summary, status)
     VALUES ('catalog_preview', ?, 'ready_offline')`
  ).run(`Prepared ${products.length} sync-eligible products (saleable stock only; costs excluded)`);

  return {
    exportedAt: new Date().toISOString(),
    productCount: products.length,
    products,
  };
}
