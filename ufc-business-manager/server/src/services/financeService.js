import { generateDocNumber, getDb } from '../db/database.js';
import { hasPermission } from '../middleware/auth.js';

export function createExpense({ category, title, amount, expenseDate, paymentMethod = 'cash', notes = '', userId }) {
  const db = getDb();
  const amt = Number(amount);
  if (!Number.isFinite(amt) || amt <= 0) throw new Error('Expense amount must be greater than zero');
  const dateStr = expenseDate || new Date().toISOString().slice(0, 10);
  const expenseNumber = generateDocNumber(db, 'expenses', 'expense_number', 'EXP');

  const res = db
    .prepare(
      `INSERT INTO expenses (expense_number, category, title, amount, expense_date, payment_method, notes, created_by)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?)`
    )
    .run(expenseNumber, category, title.trim(), amt, dateStr, paymentMethod, notes, userId);

  return db.prepare('SELECT * FROM expenses WHERE id = ?').get(res.lastInsertRowid);
}

export function listExpenses({ fromDate, toDate, category } = {}) {
  const db = getDb();
  let sql = 'SELECT * FROM expenses WHERE 1=1';
  const params = [];
  if (fromDate) {
    sql += ' AND expense_date >= ?';
    params.push(fromDate);
  }
  if (toDate) {
    sql += ' AND expense_date <= ?';
    params.push(toDate);
  }
  if (category) {
    sql += ' AND category = ?';
    params.push(category);
  }
  sql += ' ORDER BY expense_date DESC, id DESC';
  return db.prepare(sql).all(...params);
}

export function getProfitAndLoss({ fromDate, toDate } = {}) {
  const db = getDb();
  const dateFilterInv = [];
  const paramsInv = [];
  if (fromDate) {
    dateFilterInv.push('invoice_date >= ?');
    paramsInv.push(fromDate);
  }
  if (toDate) {
    dateFilterInv.push('invoice_date <= ?');
    paramsInv.push(toDate);
  }
  const whereInv = dateFilterInv.length ? `AND ${dateFilterInv.join(' AND ')}` : '';

  const salesAgg = db
    .prepare(
      `SELECT
        COUNT(*) as invoice_count,
        COALESCE(SUM(subtotal - discount_amount), 0) as gross_sales_net_discount,
        COALESCE(SUM(tax_amount), 0) as total_tax,
        COALESCE(SUM(delivery_charges), 0) as total_delivery,
        COALESCE(SUM(grand_total), 0) as total_billed,
        COALESCE(SUM(total_cost_snapshot), 0) as gross_cogs_snapshot,
        COALESCE(SUM(total_profit_snapshot), 0) as gross_profit_before_returns
       FROM invoices
       WHERE status != 'cancelled' ${whereInv}`
    )
    .get(...paramsInv);

  // Subtract returns (using return_items historical price & cost snapshots!)
  const dateFilterRet = [];
  const paramsRet = [];
  if (fromDate) {
    dateFilterRet.push('r.return_date >= ?');
    paramsRet.push(fromDate);
  }
  if (toDate) {
    dateFilterRet.push('r.return_date <= ?');
    paramsRet.push(toDate);
  }
  const whereRet = dateFilterRet.length ? `AND ${dateFilterRet.join(' AND ')}` : '';

  const retAgg = db
    .prepare(
      `SELECT
        COALESCE(SUM(ri.line_amount), 0) as returned_sales,
        COALESCE(SUM(ri.quantity * ri.unit_cost_snapshot), 0) as returned_cogs
       FROM return_items ri
       JOIN returns r ON r.id = ri.return_id
       WHERE r.return_type = 'customer_return' ${whereRet}`
    )
    .get(...paramsRet);

  // Damaged / Breakage losses (standalone & returned-damaged write-offs)
  const dateFilterDmg = [];
  const paramsDmg = [];
  if (fromDate) {
    dateFilterDmg.push('logged_date >= ?');
    paramsDmg.push(fromDate);
  }
  if (toDate) {
    dateFilterDmg.push('logged_date <= ?');
    paramsDmg.push(toDate);
  }
  const whereDmg = dateFilterDmg.length ? `WHERE ${dateFilterDmg.join(' AND ')}` : '';
  const dmgAgg = db
    .prepare(`SELECT COALESCE(SUM(total_loss_value), 0) as breakage_loss FROM damage_logs ${whereDmg}`)
    .get(...paramsDmg);

  // Operating Expenses
  const dateFilterExp = [];
  const paramsExp = [];
  if (fromDate) {
    dateFilterExp.push('expense_date >= ?');
    paramsExp.push(fromDate);
  }
  if (toDate) {
    dateFilterExp.push('expense_date <= ?');
    paramsExp.push(toDate);
  }
  const whereExp = dateFilterExp.length ? `WHERE ${dateFilterExp.join(' AND ')}` : '';
  const expAgg = db
    .prepare(`SELECT COALESCE(SUM(amount), 0) as total_expenses FROM expenses ${whereExp}`)
    .get(...paramsExp);

  const expensesByCategory = db
    .prepare(
      `SELECT category, COALESCE(SUM(amount), 0) as total
       FROM expenses ${whereExp}
       GROUP BY category
       ORDER BY total DESC`
    )
    .all(...paramsExp);

  // Monthly P&L series
  const monthlySeries = db
    .prepare(
      `SELECT
        substr(invoice_date, 1, 7) as month,
        COALESCE(SUM(subtotal - discount_amount), 0) as revenue,
        COALESCE(SUM(total_cost_snapshot), 0) as cogs,
        COALESCE(SUM(total_profit_snapshot), 0) as gross_profit
       FROM invoices
       WHERE status != 'cancelled' ${whereInv}
       GROUP BY substr(invoice_date, 1, 7)
       ORDER BY month ASC`
    )
    .all(...paramsInv);

  const netSales = Number((salesAgg.gross_sales_net_discount - retAgg.returned_sales).toFixed(2));
  const netCogs = Number((salesAgg.gross_cogs_snapshot - retAgg.returned_cogs).toFixed(2));
  const grossProfit = Number((netSales - netCogs).toFixed(2));
  const breakageLoss = Number(Number(dmgAgg.breakage_loss || 0).toFixed(2));
  const totalExpenses = Number(Number(expAgg.total_expenses || 0).toFixed(2));
  const netProfit = Number((grossProfit - breakageLoss - totalExpenses).toFixed(2));
  const grossMarginPct = netSales > 0 ? Number(((grossProfit / netSales) * 100).toFixed(2)) : 0;
  const netMarginPct = netSales > 0 ? Number(((netProfit / netSales) * 100).toFixed(2)) : 0;

  return {
    invoiceCount: salesAgg.invoice_count,
    grossSales: Number(salesAgg.gross_sales_net_discount.toFixed(2)),
    returnedSales: Number(retAgg.returned_sales.toFixed(2)),
    netSales,
    grossCogs: Number(salesAgg.gross_cogs_snapshot.toFixed(2)),
    returnedCogs: Number(retAgg.returned_cogs.toFixed(2)),
    netCogs,
    grossProfit,
    breakageLoss,
    totalExpenses,
    netProfit,
    grossMarginPct,
    netMarginPct,
    expensesByCategory,
    monthlySeries,
  };
}

export function getDashboardSummary(user) {
  const db = getDb();

  // Operational summary (non-sensitive, safe for general Dashboard)
  const productCounts = db
    .prepare(
      `SELECT
        COUNT(*) as total_products,
        COALESCE(SUM(saleable_stock), 0) as total_saleable_stock,
        COALESCE(SUM(damaged_stock), 0) as total_damaged_stock,
        SUM(CASE WHEN saleable_stock <= min_stock_alert THEN 1 ELSE 0 END) as low_stock_count
       FROM products WHERE active = 1`
    )
    .get();

  const categoryCount = db
    .prepare('SELECT COUNT(*) as total_categories FROM categories WHERE active = 1')
    .get().total_categories;

  const categoryBreakdown = db
    .prepare(
      `SELECT c.id, c.name,
        COUNT(p.id) as product_count,
        COALESCE(SUM(p.saleable_stock), 0) as saleable_stock,
        COALESCE(SUM(p.damaged_stock), 0) as damaged_stock
       FROM categories c
       LEFT JOIN products p ON p.category_id = c.id AND p.active = 1
       WHERE c.active = 1
       GROUP BY c.id
       ORDER BY product_count DESC, c.name ASC`
    )
    .all();

  const receivables = db
    .prepare(
      `SELECT COALESCE(SUM(current_balance), 0) as total_receivables,
        COUNT(CASE WHEN current_balance > 0 THEN 1 END) as customers_with_due
       FROM customers WHERE active = 1`
    )
    .get();

  const payables = db
    .prepare(
      `SELECT COALESCE(SUM(current_balance), 0) as total_payables,
        COUNT(CASE WHEN current_balance > 0 THEN 1 END) as suppliers_with_due
       FROM suppliers WHERE active = 1`
    )
    .get();

  const lowStockItems = db
    .prepare(
      `SELECT p.id, p.sku, p.name, p.saleable_stock, p.damaged_stock, p.min_stock_alert, c.name as category_name
       FROM products p
       JOIN categories c ON c.id = p.category_id
       WHERE p.active = 1 AND p.saleable_stock <= p.min_stock_alert
       ORDER BY p.saleable_stock ASC
       LIMIT 10`
    )
    .all();

  const recentInvoices = db
    .prepare(
      `SELECT id, invoice_number, customer_name_snapshot, invoice_date, payment_status, status, sale_mode
       FROM invoices
       ORDER BY id DESC LIMIT 6`
    )
    .all();

  const recentPayments = db
    .prepare(
      `SELECT p.id, p.payment_number, p.party_type, p.amount, p.payment_method, p.payment_date,
        COALESCE(c.name, s.name) as party_name
       FROM payments p
       LEFT JOIN customers c ON c.id = p.customer_id
       LEFT JOIN suppliers s ON s.id = p.supplier_id
       ORDER BY p.id DESC LIMIT 6`
    )
    .all();

  const recentStockMovements = db
    .prepare(
      `SELECT sm.id, sm.movement_type, sm.quantity, sm.stock_bucket, sm.notes, sm.created_at,
        p.name as product_name, p.sku
       FROM stock_movements sm
       JOIN products p ON p.id = sm.product_id
       ORDER BY sm.id DESC LIMIT 8`
    )
    .all();

  const result = {
    inventory: {
      totalProducts: productCounts.total_products,
      totalCategories: categoryCount,
      totalSaleableStock: productCounts.total_saleable_stock,
      totalDamagedStock: productCounts.total_damaged_stock,
      lowStockCount: productCounts.low_stock_count,
      categoryBreakdown,
      lowStockItems,
    },
    accounts: {
      customerReceivables: Number(Number(receivables.total_receivables).toFixed(2)),
      customersWithDue: receivables.customers_with_due,
      supplierPayables: Number(Number(payables.total_payables).toFixed(2)),
      suppliersWithDue: payables.suppliers_with_due,
    },
    recentTransactions: {
      invoices: recentInvoices,
      payments: recentPayments,
      stockMovements: recentStockMovements,
    },
    salesOverview: null,
    profitOverview: null,
  };

  // Separate Sales Overview (only if authorized)
  if (hasPermission(user, 'view_sales_overview') || hasPermission(user, 'view_profit')) {
    const today = new Date().toISOString().slice(0, 10);
    const monthPrefix = today.slice(0, 7);

    const todaySales = db
      .prepare(
        `SELECT COUNT(*) as count, COALESCE(SUM(grand_total - returned_amount), 0) as total
         FROM invoices WHERE status != 'cancelled' AND invoice_date = ?`
      )
      .get(today);
    const monthSales = db
      .prepare(
        `SELECT COUNT(*) as count, COALESCE(SUM(grand_total - returned_amount), 0) as total
         FROM invoices WHERE status != 'cancelled' AND substr(invoice_date, 1, 7) = ?`
      )
      .get(monthPrefix);
    const allSales = db
      .prepare(
        `SELECT COUNT(*) as count, COALESCE(SUM(grand_total - returned_amount), 0) as total
         FROM invoices WHERE status != 'cancelled'`
      )
      .get();
    const dailyTrend = db
      .prepare(
        `SELECT invoice_date as date, COALESCE(SUM(grand_total - returned_amount), 0) as total, COUNT(*) as count
         FROM invoices WHERE status != 'cancelled'
         GROUP BY invoice_date
         ORDER BY invoice_date DESC LIMIT 14`
      )
      .all()
      .reverse();

    result.salesOverview = {
      todayTotal: Number(todaySales.total.toFixed(2)),
      todayCount: todaySales.count,
      monthTotal: Number(monthSales.total.toFixed(2)),
      monthCount: monthSales.count,
      allTimeTotal: Number(allSales.total.toFixed(2)),
      allTimeCount: allSales.count,
      dailyTrend,
    };
  }

  // Separate Admin-Only Profit Overview
  if (hasPermission(user, 'view_profit')) {
    const today = new Date().toISOString().slice(0, 10);
    const monthPrefix = today.slice(0, 7);
    const monthPnl = getProfitAndLoss({
      fromDate: `${monthPrefix}-01`,
      toDate: `${monthPrefix}-31`,
    });
    const allTimePnl = getProfitAndLoss();
    result.profitOverview = {
      month: monthPnl,
      allTime: allTimePnl,
    };
  }

  return result;
}
