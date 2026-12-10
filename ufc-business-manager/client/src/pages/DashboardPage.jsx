import React, { useEffect, useState } from 'react';
import {
  AlertTriangle,
  Archive,
  Boxes,
  Crown,
  Layers,
  Package,
  Receipt,
  ShieldAlert,
  TrendingUp,
  Users,
  Wallet,
} from 'lucide-react';
import { apiFetch, fmtMoney, hasPerm } from '../api.js';
import { ModuleBanner, StatusBadge } from '../components/RoyalOrnament.jsx';

export function DashboardPage({ user, settings, onNavigate }) {
  const [data, setData] = useState(null);
  const [tab, setTab] = useState('operational');
  const [error, setError] = useState('');

  const canSales = hasPerm(user, 'view_sales_overview') || hasPerm(user, 'view_profit');
  const canProfit = hasPerm(user, 'view_profit');
  const sym = settings?.currency_symbol || 'Rs.';

  useEffect(() => {
    apiFetch('/dashboard')
      .then(setData)
      .catch((e) => setError(e.message));
  }, []);

  if (error) {
    return (
      <div className="p-6 rounded-xl bg-[#8B2635]/10 border border-[#8B2635]/40 text-[#8B2635]">
        {error}
      </div>
    );
  }

  if (!data) {
    return <div className="p-8 text-center text-[#7A5C12] font-medium">Loading UFC Operations...</div>;
  }

  const maxCatCount = Math.max(1, ...data.inventory.categoryBreakdown.map((c) => c.product_count));

  return (
    <div>
      <ModuleBanner
        title="UFC Business Command Center"
        subtitle="Operational inventory, fragile stock control, receivables & payables overview"
        actions={
          <div className="flex flex-wrap gap-2">
            <button
              onClick={() => setTab('operational')}
              className={`px-3.5 py-1.5 rounded-lg text-xs font-semibold border transition cursor-pointer ${
                tab === 'operational'
                  ? 'bg-[#C9A227] text-[#0B0B0D] border-[#E8CC6E]'
                  : 'bg-[#141418] text-[#FAF7F0] border-[#C9A227]/40 hover:border-[#C9A227]'
              }`}
            >
              Operational Dashboard
            </button>
            {canSales && (
              <button
                onClick={() => setTab('sales')}
                className={`px-3.5 py-1.5 rounded-lg text-xs font-semibold border transition cursor-pointer ${
                  tab === 'sales'
                    ? 'bg-[#C9A227] text-[#0B0B0D] border-[#E8CC6E]'
                    : 'bg-[#141418] text-[#FAF7F0] border-[#C9A227]/40 hover:border-[#C9A227]'
                }`}
              >
                Sales Overview
              </button>
            )}
            {canProfit && (
              <button
                onClick={() => setTab('profit')}
                className={`px-3.5 py-1.5 rounded-lg text-xs font-semibold border transition cursor-pointer inline-flex items-center gap-1.5 ${
                  tab === 'profit'
                    ? 'bg-[#C9A227] text-[#0B0B0D] border-[#E8CC6E]'
                    : 'bg-[#141418] text-[#E8CC6E] border-[#C9A227]/40 hover:border-[#C9A227]'
                }`}
              >
                <Crown className="w-3.5 h-3.5" /> Admin Profit Overview
              </button>
            )}
          </div>
        }
      />

      {tab === 'operational' && (
        <div className="space-y-6">
          {/* Operational KPI Cards (No overall sales or profit figures here) */}
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-6 gap-4">
            <KpiCard
              icon={<Package className="w-5 h-5 text-[#9A7414]" />}
              label="Total Products"
              value={data.inventory.totalProducts}
              sub="Active SKUs"
            />
            <KpiCard
              icon={<Layers className="w-5 h-5 text-[#9A7414]" />}
              label="Total Categories"
              value={data.inventory.totalCategories}
              sub="Crockery lines"
            />
            <KpiCard
              icon={<Boxes className="w-5 h-5 text-[#9A7414]" />}
              label="Saleable Stock"
              value={data.inventory.totalSaleableStock}
              sub="Available to sell"
            />
            <KpiCard
              icon={<ShieldAlert className="w-5 h-5 text-[#8B2635]" />}
              label="Damaged / Broken"
              value={data.inventory.totalDamagedStock}
              sub="Excluded from saleable"
              alert={data.inventory.totalDamagedStock > 0}
            />
            <KpiCard
              icon={<Users className="w-5 h-5 text-[#9A7414]" />}
              label="Customer Receivables"
              value={fmtMoney(data.accounts.customerReceivables, sym)}
              sub={`${data.accounts.customersWithDue} accounts due`}
            />
            <KpiCard
              icon={<Wallet className="w-5 h-5 text-[#9A7414]" />}
              label="Supplier Payables"
              value={fmtMoney(data.accounts.supplierPayables, sym)}
              sub={`${data.accounts.suppliersWithDue} suppliers due`}
            />
          </div>

          <div className="grid lg:grid-cols-12 gap-6">
            {/* Product Count per Category Chart */}
            <div className="lg:col-span-7 ufc-card p-5">
              <div className="flex items-center justify-between mb-4">
                <div>
                  <h2 className="font-royal text-lg font-bold text-[#0B0B0D]">
                    Product Count &amp; Stock per Category
                  </h2>
                  <p className="text-xs text-[#5A5344]">
                    Active crockery distribution &amp; saleable vs damaged quantities
                  </p>
                </div>
                <button
                  onClick={() => onNavigate('categories')}
                  className="text-xs font-semibold text-[#7A5C12] hover:underline cursor-pointer"
                >
                  Manage Categories →
                </button>
              </div>
              <div className="space-y-3">
                {data.inventory.categoryBreakdown.map((cat) => {
                  const pct = Math.round((cat.product_count / maxCatCount) * 100);
                  return (
                    <div key={cat.id} className="space-y-1">
                      <div className="flex justify-between text-sm">
                        <span className="font-semibold text-[#0B0B0D]">{cat.name}</span>
                        <span className="text-xs text-[#5A5344]">
                          <strong className="text-[#0B0B0D]">{cat.product_count}</strong> products •{' '}
                          <strong className="text-[#7A5C12]">{cat.saleable_stock}</strong> saleable
                          {cat.damaged_stock > 0 && (
                            <span className="text-[#8B2635]"> • {cat.damaged_stock} damaged</span>
                          )}
                        </span>
                      </div>
                      <div className="h-2.5 w-full rounded-full bg-[#F4EDE0] overflow-hidden border border-[#C9A227]/25">
                        <div
                          className="h-full rounded-full bg-gradient-to-r from-[#0B0B0D] via-[#7A5C12] to-[#D4AF37]"
                          style={{ width: `${Math.max(pct, 6)}%` }}
                        />
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>

            {/* Alerts & Notifications */}
            <div className="lg:col-span-5 ufc-card p-5">
              <div className="flex items-center justify-between mb-4">
                <h2 className="font-royal text-lg font-bold text-[#0B0B0D] flex items-center gap-2">
                  <AlertTriangle className="w-4 h-4 text-[#9A7414]" /> Alerts &amp; Notifications
                </h2>
                <span className="text-xs px-2 py-0.5 rounded-full bg-[#FAF7F0] border border-[#C9A227]/50 text-[#7A5C12] font-semibold">
                  {data.inventory.lowStockCount} Low Stock
                </span>
              </div>

              {data.inventory.lowStockItems.length === 0 ? (
                <div className="p-4 rounded-lg bg-[#FAF7F0] border border-[#C9A227]/30 text-sm text-[#5A5344]">
                  All active crockery SKUs are above minimum stock alert thresholds.
                </div>
              ) : (
                <div className="space-y-2 max-h-64 overflow-y-auto pr-1">
                  {data.inventory.lowStockItems.map((item) => (
                    <div
                      key={item.id}
                      className="flex items-center justify-between p-2.5 rounded-lg bg-[#FAF7F0] border border-[#C9A227]/30"
                    >
                      <div>
                        <div className="text-sm font-semibold text-[#0B0B0D]">{item.name}</div>
                        <div className="text-xs text-[#5A5344]">
                          {item.sku} • {item.category_name}
                        </div>
                      </div>
                      <div className="text-right">
                        <div className="text-xs font-bold text-[#8B2635]">
                          {item.saleable_stock} left
                        </div>
                        <div className="text-[11px] text-[#5A5344]">
                          Min: {item.min_stock_alert}
                        </div>
                      </div>
                    </div>
                  ))}
                </div>
              )}

              {data.inventory.totalDamagedStock > 0 && (
                <div className="mt-4 p-3 rounded-lg bg-[#8B2635]/8 border border-[#8B2635]/30 flex items-center justify-between">
                  <span className="text-xs font-medium text-[#8B2635]">
                    {data.inventory.totalDamagedStock} broken/damaged units held outside saleable stock.
                  </span>
                  {hasPerm(user, 'manage_damages') && (
                    <button
                      onClick={() => onNavigate('damages')}
                      className="text-xs font-bold text-[#8B2635] underline cursor-pointer"
                    >
                      Review
                    </button>
                  )}
                </div>
              )}
            </div>
          </div>

          {/* Recent Operational Transactions */}
          <div className="grid lg:grid-cols-2 gap-6">
            <div className="ufc-card p-5">
              <div className="flex items-center justify-between mb-3">
                <h2 className="font-royal text-lg font-bold text-[#0B0B0D] flex items-center gap-2">
                  <Receipt className="w-4 h-4 text-[#9A7414]" /> Recent Invoices
                </h2>
                {hasPerm(user, 'view_invoices') && (
                  <button
                    onClick={() => onNavigate('invoices')}
                    className="text-xs font-semibold text-[#7A5C12] hover:underline cursor-pointer"
                  >
                    View All →
                  </button>
                )}
              </div>
              <div className="overflow-x-auto">
                <table className="w-full text-sm">
                  <thead>
                    <tr className="border-b border-[#C9A227]/30 text-left text-xs uppercase text-[#7A5C12]">
                      <th className="py-2">Invoice #</th>
                      <th className="py-2">Customer</th>
                      <th className="py-2">Date</th>
                      <th className="py-2">Status</th>
                    </tr>
                  </thead>
                  <tbody>
                    {data.recentTransactions.invoices.length === 0 ? (
                      <tr>
                        <td colSpan={4} className="py-6 text-center text-[#5A5344]">
                          No invoices recorded yet.
                        </td>
                      </tr>
                    ) : (
                      data.recentTransactions.invoices.map((inv) => (
                        <tr key={inv.id} className="border-b border-[#F4EDE0]">
                          <td className="py-2 font-semibold text-[#0B0B0D]">{inv.invoice_number}</td>
                          <td className="py-2 text-[#5A5344]">{inv.customer_name_snapshot}</td>
                          <td className="py-2 text-xs text-[#5A5344]">{inv.invoice_date}</td>
                          <td className="py-2">
                            <StatusBadge status={inv.payment_status} />
                          </td>
                        </tr>
                      ))
                    )}
                  </tbody>
                </table>
              </div>
            </div>

            <div className="ufc-card p-5">
              <div className="flex items-center justify-between mb-3">
                <h2 className="font-royal text-lg font-bold text-[#0B0B0D] flex items-center gap-2">
                  <Archive className="w-4 h-4 text-[#9A7414]" /> Recent Stock Movements
                </h2>
                <button
                  onClick={() => onNavigate('inventory')}
                  className="text-xs font-semibold text-[#7A5C12] hover:underline cursor-pointer"
                >
                  Stock Ledger →
                </button>
              </div>
              <div className="overflow-x-auto">
                <table className="w-full text-sm">
                  <thead>
                    <tr className="border-b border-[#C9A227]/30 text-left text-xs uppercase text-[#7A5C12]">
                      <th className="py-2">Product</th>
                      <th className="py-2">Movement</th>
                      <th className="py-2 text-right">Qty</th>
                      <th className="py-2">Bucket</th>
                    </tr>
                  </thead>
                  <tbody>
                    {data.recentTransactions.stockMovements.length === 0 ? (
                      <tr>
                        <td colSpan={4} className="py-6 text-center text-[#5A5344]">
                          No stock movements yet.
                        </td>
                      </tr>
                    ) : (
                      data.recentTransactions.stockMovements.map((m) => (
                        <tr key={m.id} className="border-b border-[#F4EDE0]">
                          <td className="py-2 font-medium text-[#0B0B0D] truncate max-w-[180px]">
                            {m.product_name}
                          </td>
                          <td className="py-2 text-xs text-[#5A5344]">
                            {m.movement_type.replace(/_/g, ' ')}
                          </td>
                          <td className="py-2 text-right font-semibold">{m.quantity}</td>
                          <td className="py-2">
                            <StatusBadge status={m.stock_bucket} />
                          </td>
                        </tr>
                      ))
                    )}
                  </tbody>
                </table>
              </div>
            </div>
          </div>
        </div>
      )}

      {tab === 'sales' && canSales && data.salesOverview && (
        <div className="space-y-6">
          <div className="grid sm:grid-cols-3 gap-4">
            <KpiCard
              icon={<TrendingUp className="w-5 h-5 text-[#9A7414]" />}
              label="Today's Sales"
              value={fmtMoney(data.salesOverview.todayTotal, sym)}
              sub={`${data.salesOverview.todayCount} invoices`}
            />
            <KpiCard
              icon={<TrendingUp className="w-5 h-5 text-[#9A7414]" />}
              label="This Month's Sales"
              value={fmtMoney(data.salesOverview.monthTotal, sym)}
              sub={`${data.salesOverview.monthCount} invoices`}
            />
            <KpiCard
              icon={<Receipt className="w-5 h-5 text-[#9A7414]" />}
              label="All-Time Sales"
              value={fmtMoney(data.salesOverview.allTimeTotal, sym)}
              sub={`${data.salesOverview.allTimeCount} invoices`}
            />
          </div>

          <div className="ufc-card p-6">
            <h2 className="font-royal text-lg font-bold text-[#0B0B0D] mb-4">
              Daily Sales Trend (Recent Days)
            </h2>
            {data.salesOverview.dailyTrend.length === 0 ? (
              <p className="text-sm text-[#5A5344]">No sales recorded yet.</p>
            ) : (
              <div className="space-y-2">
                {(() => {
                  const maxVal = Math.max(
                    1,
                    ...data.salesOverview.dailyTrend.map((d) => d.total)
                  );
                  return data.salesOverview.dailyTrend.map((d) => (
                    <div key={d.date} className="grid grid-cols-12 items-center gap-3 text-sm">
                      <div className="col-span-3 sm:col-span-2 text-xs font-medium text-[#5A5344]">
                        {d.date}
                      </div>
                      <div className="col-span-6 sm:col-span-7 h-3 rounded-full bg-[#F4EDE0] overflow-hidden">
                        <div
                          className="h-full rounded-full bg-gradient-to-r from-[#0B0B0D] to-[#C9A227]"
                          style={{ width: `${Math.max(4, (d.total / maxVal) * 100)}%` }}
                        />
                      </div>
                      <div className="col-span-3 text-right font-semibold text-[#0B0B0D]">
                        {fmtMoney(d.total, sym)}
                      </div>
                    </div>
                  ));
                })()}
              </div>
            )}
          </div>
        </div>
      )}

      {tab === 'profit' && canProfit && data.profitOverview && (
        <div className="space-y-6">
          <div className="p-3.5 rounded-xl bg-[#0B0B0D] text-[#E8CC6E] border border-[#C9A227] flex items-center justify-between text-xs font-semibold">
            <span className="flex items-center gap-2">
              <Crown className="w-4 h-4" /> ADMIN CONFIDENTIAL — Historical Landed Cost &amp; Net Profit Overview
            </span>
            <button
              onClick={() => onNavigate('profit_loss')}
              className="underline hover:text-white cursor-pointer"
            >
              Open Full P&amp;L Statement →
            </button>
          </div>

          <div className="grid sm:grid-cols-2 lg:grid-cols-4 gap-4">
            <KpiCard
              icon={<TrendingUp className="w-5 h-5 text-[#9A7414]" />}
              label="Monthly Net Sales"
              value={fmtMoney(data.profitOverview.month.netSales, sym)}
              sub={`Gross Margin ${data.profitOverview.month.grossMarginPct}%`}
            />
            <KpiCard
              icon={<Crown className="w-5 h-5 text-[#9A7414]" />}
              label="Monthly Gross Profit"
              value={fmtMoney(data.profitOverview.month.grossProfit, sym)}
              sub={`COGS: ${fmtMoney(data.profitOverview.month.netCogs, sym)}`}
            />
            <KpiCard
              icon={<Wallet className="w-5 h-5 text-[#8B2635]" />}
              label="Expenses + Breakage"
              value={fmtMoney(
                data.profitOverview.month.totalExpenses + data.profitOverview.month.breakageLoss,
                sym
              )}
              sub={`Breakage: ${fmtMoney(data.profitOverview.month.breakageLoss, sym)}`}
            />
            <KpiCard
              icon={<Crown className="w-5 h-5 text-[#0B0B0D]" />}
              label="Monthly Net Profit"
              value={fmtMoney(data.profitOverview.month.netProfit, sym)}
              sub={`Net Margin ${data.profitOverview.month.netMarginPct}%`}
              alert={data.profitOverview.month.netProfit < 0}
            />
          </div>

          <div className="ufc-card p-6">
            <h2 className="font-royal text-lg font-bold text-[#0B0B0D] mb-3">
              All-Time Financial Summary
            </h2>
            <div className="grid sm:grid-cols-3 gap-4 text-sm">
              <div className="p-4 rounded-lg bg-[#FAF7F0] border border-[#C9A227]/30">
                <div className="text-xs text-[#5A5344]">All-Time Net Sales</div>
                <div className="text-xl font-bold text-[#0B0B0D] mt-1">
                  {fmtMoney(data.profitOverview.allTime.netSales, sym)}
                </div>
              </div>
              <div className="p-4 rounded-lg bg-[#FAF7F0] border border-[#C9A227]/30">
                <div className="text-xs text-[#5A5344]">All-Time Gross Profit</div>
                <div className="text-xl font-bold text-[#7A5C12] mt-1">
                  {fmtMoney(data.profitOverview.allTime.grossProfit, sym)}
                </div>
              </div>
              <div className="p-4 rounded-lg bg-[#0B0B0D] border border-[#C9A227]">
                <div className="text-xs text-[#E8CC6E]">All-Time Net Profit</div>
                <div className="text-xl font-bold text-white mt-1">
                  {fmtMoney(data.profitOverview.allTime.netProfit, sym)}
                </div>
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

function KpiCard({ icon, label, value, sub, alert = false }) {
  return (
    <div
      className={`ufc-card p-4 relative overflow-hidden ${
        alert ? 'border-[#8B2635]/50' : ''
      }`}
    >
      <div className="flex items-start justify-between">
        <div className="p-2 rounded-lg bg-[#FAF7F0] border border-[#C9A227]/35">{icon}</div>
      </div>
      <div className="mt-3">
        <div className="text-xs font-semibold uppercase tracking-wider text-[#5A5344]">
          {label}
        </div>
        <div className={`text-xl font-bold mt-1 ${alert ? 'text-[#8B2635]' : 'text-[#0B0B0D]'}`}>
          {value}
        </div>
        {sub && <div className="text-xs text-[#7A5C12] mt-0.5">{sub}</div>}
      </div>
    </div>
  );
}
