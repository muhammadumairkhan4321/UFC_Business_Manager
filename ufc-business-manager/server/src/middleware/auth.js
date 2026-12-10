import crypto from 'node:crypto';
import { ALL_PERMISSIONS, getDb, verifyPassword } from '../db/database.js';

export function getEffectivePermissions(user) {
  if (!user) return [];
  if (user.role === 'admin') return [...ALL_PERMISSIONS];
  try {
    const parsed = JSON.parse(user.permissions_json || '[]');
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

export function hasPermission(user, perm) {
  if (!user) return false;
  if (user.role === 'admin') return true;
  return getEffectivePermissions(user).includes(perm);
}

export function authenticateUser(username, password) {
  const db = getDb();
  const user = db
    .prepare('SELECT * FROM users WHERE username = ? AND active = 1')
    .get(String(username || '').trim());
  if (!user || !verifyPassword(password, user.password_hash)) {
    return null;
  }

  const token = crypto.randomBytes(32).toString('hex');
  const expiresAt = new Date(Date.now() + 7 * 24 * 60 * 60 * 1000).toISOString();
  db.prepare('INSERT INTO sessions (token, user_id, expires_at) VALUES (?, ?, ?)').run(
    token,
    user.id,
    expiresAt
  );

  return {
    token,
    user: sanitizeUser(user),
  };
}

export function sanitizeUser(user) {
  return {
    id: user.id,
    username: user.username,
    full_name: user.full_name,
    role: user.role,
    phone: user.phone,
    active: Boolean(user.active),
    permissions: getEffectivePermissions(user),
    created_at: user.created_at,
  };
}

export function requireAuth(req, res, next) {
  const authHeader = req.headers.authorization || '';
  const queryToken = req.query.token;
  const token = authHeader.startsWith('Bearer ')
    ? authHeader.slice(7).trim()
    : typeof queryToken === 'string'
      ? queryToken.trim()
      : '';

  if (!token) {
    return res.status(401).json({ error: 'Authentication required' });
  }

  const db = getDb();
  const row = db
    .prepare(
      `SELECT u.*, s.expires_at
       FROM sessions s
       JOIN users u ON u.id = s.user_id
       WHERE s.token = ? AND u.active = 1`
    )
    .get(token);

  if (!row || new Date(row.expires_at).getTime() < Date.now()) {
    if (row) db.prepare('DELETE FROM sessions WHERE token = ?').run(token);
    return res.status(401).json({ error: 'Session expired or invalid' });
  }

  req.user = {
    ...row,
    permissions: getEffectivePermissions(row),
  };
  req.token = token;
  next();
}

export function requirePermission(...perms) {
  return (req, res, next) => {
    if (!req.user) {
      return res.status(401).json({ error: 'Authentication required' });
    }
    if (req.user.role === 'admin') {
      return next();
    }
    const allowed = perms.some((p) => req.user.permissions.includes(p));
    if (!allowed) {
      return res.status(403).json({
        error: `Access denied. Missing required permission: ${perms.join(' or ')}`,
      });
    }
    next();
  };
}

export function maskProductCosts(product, user) {
  if (!product) return product;
  if (hasPermission(user, 'view_costs')) return product;
  const clone = { ...product };
  delete clone.purchase_cost;
  delete clone.landed_cost;
  delete clone.stock_cost_value;
  return clone;
}

export function maskInvoiceFinancials(invoice, user) {
  if (!invoice) return invoice;
  const canProfit = hasPermission(user, 'view_profit');
  const canCosts = hasPermission(user, 'view_costs');
  if (canProfit && canCosts) return invoice;

  const clone = { ...invoice };
  if (!canProfit) {
    delete clone.total_profit_snapshot;
  }
  if (!canCosts) {
    delete clone.total_cost_snapshot;
  }
  if (Array.isArray(clone.items)) {
    clone.items = clone.items.map((item) => {
      const it = { ...item };
      if (!canCosts) {
        delete it.unit_purchase_cost_snapshot;
        delete it.unit_landed_cost_snapshot;
        delete it.line_cost_snapshot;
      }
      if (!canProfit) {
        delete it.line_profit_snapshot;
      }
      return it;
    });
  }
  return clone;
}
