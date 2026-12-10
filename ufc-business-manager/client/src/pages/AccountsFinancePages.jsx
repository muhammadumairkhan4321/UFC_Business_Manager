import React, { useEffect, useState } from 'react';
import {
  Crown,
  Download,
  FileSpreadsheet,
  FileText,
  Plus,
  Wallet,
} from 'lucide-react';
import {
  apiFetch,
  downloadAuthorizedFile,
  fmtMoney,
  hasPerm,
  openAuthorizedPdf,
} from '../api.js';
import { ModuleBanner } from '../components/RoyalOrnament.jsx';

export function LedgerPage({ partyType = 'customer', initialPartyId = null, user, settings }) {
  const [parties, setParties] = useState([]);
  const [partyId, setPartyId] = useState(initialPartyId ? String(initialPartyId) : '');
  const [statement, setStatement] = useState(null);
  const [fromDate, setFromDate] = useState('');
  const [toDate, setToDate] = useState('');
  const [payAmount, setPayAmount] = useState('');
  const [payMethod, setPayMethod] = useState('cash');
  const [payNotes, setPayNotes] = useState('');

  const canPay = hasPerm(user, 'manage_payments');
  const sym = settings?.currency_symbol || 'Rs.';

  useEffect(() => {
    const endpoint = partyType === 'customer' ? '/customers' : '/suppliers';
    apiFetch(endpoint).then((rows) => {
      setParties(rows);
      if (initialPartyId) {
        setPartyId(String(initialPartyId));
      } else if (rows.length) {
        const preferred = rows.find((r) => r.customer_type === 'retailer') || rows[0];
        setPartyId(String(preferred.id));
      }
    });
  }, [partyType, initialPartyId]);

  const loadStatement = () => {
    if (!partyId) return;
    const endpoint =
      partyType === 'customer'
        ? `/customers/${partyId}/statement`
        : `/suppliers/${partyId}/statement`;
    const qs = new URLSearchParams();
    if (fromDate) qs.set('fromDate', fromDate);
    if (toDate) qs.set('toDate', toDate);
    apiFetch(`${endpoint}?${qs.toString()}`).then(setStatement);
  };

  useEffect(() => {
    loadStatement();
  }, [partyId, fromDate, toDate]);

  const submitQuickPay = async (e) => {
    e.preventDefault();
    try {
      await apiFetch('/payments', {
        method: 'POST',
        body: {
          partyType,
          partyId: Number(partyId),
          amount: Number(payAmount),
          paymentMethod: payMethod,
          notes: payNotes,
        },
      });
      setPayAmount('');
      setPayNotes('');
      loadStatement();
    } catch (err) {
      alert(err.message);
    }
  };

  const reportType = partyType === 'customer' ? 'customer_statement' : 'supplier_statement';

  return (
    <div>
      <ModuleBanner
        title={partyType === 'customer' ? 'Customer Accounts & Ledger' : 'Supplier Accounts & Ledger'}
        subtitle={
          partyType === 'customer'
            ? 'Track credit sales, installment payments & running receivable balances'
            : 'Track container/wholesale bills, supplier payments & running payable balances'
        }
        actions={
          partyId && (
            <div className="flex gap-2">
              <button
                onClick={() =>
                  openAuthorizedPdf(
                    `/reports/${reportType}/pdf?partyId=${partyId}&fromDate=${fromDate}&toDate=${toDate}`
                  )
                }
                className="px-3.5 py-2 rounded-lg bg-[#C9A227] text-[#0B0B0D] font-semibold text-xs inline-flex items-center gap-1.5 cursor-pointer"
              >
                <FileText className="w-4 h-4" /> Statement PDF
              </button>
              <button
                onClick={() =>
                  downloadAuthorizedFile(
                    `/reports/${reportType}/excel?partyId=${partyId}&fromDate=${fromDate}&toDate=${toDate}`,
                    `ufc-${reportType}-${partyId}.xlsx`
                  )
                }
                className="px-3.5 py-2 rounded-lg bg-[#141418] text-[#E8CC6E] border border-[#C9A227] font-semibold text-xs inline-flex items-center gap-1.5 cursor-pointer"
              >
                <FileSpreadsheet className="w-4 h-4" /> Excel
              </button>
            </div>
          )
        }
      />

      <div className="ufc-card p-4 mb-5 grid sm:grid-cols-4 gap-3 text-sm items-end">
        <div className="sm:col-span-2">
          <label className="block text-xs font-semibold text-[#5A5344] mb-1">
            Select {partyType === 'customer' ? 'Customer / Retailer' : 'Supplier'}
          </label>
          <select
            value={partyId}
            onChange={(e) => setPartyId(e.target.value)}
            className="w-full px-3 py-2 rounded-lg border border-[#C9A227]/50 bg-[#FAF7F0]"
          >
            {parties.map((p) => (
              <option key={p.id} value={p.id}>
                {p.name} {p.business_name || p.company_name ? `(${p.business_name || p.company_name})` : ''} — Bal:{' '}
                {fmtMoney(p.current_balance, sym)}
              </option>
            ))}
          </select>
        </div>
        <div>
          <label className="block text-xs font-semibold text-[#5A5344] mb-1">From Date</label>
          <input
            type="date"
            value={fromDate}
            onChange={(e) => setFromDate(e.target.value)}
            className="w-full px-3 py-2 rounded-lg border border-[#C9A227]/40"
          />
        </div>
        <div>
          <label className="block text-xs font-semibold text-[#5A5344] mb-1">To Date</label>
          <input
            type="date"
            value={toDate}
            onChange={(e) => setToDate(e.target.value)}
            className="w-full px-3 py-2 rounded-lg border border-[#C9A227]/40"
          />
        </div>
      </div>

      {statement && (
        <div className="space-y-5">
          <div className="grid sm:grid-cols-3 gap-4">
            <div className="ufc-card p-4">
              <div className="text-xs uppercase text-[#5A5344] font-semibold">Total Debit</div>
              <div className="text-xl font-bold mt-1">{fmtMoney(statement.totalDebit, sym)}</div>
            </div>
            <div className="ufc-card p-4">
              <div className="text-xs uppercase text-[#5A5344] font-semibold">Total Credit</div>
              <div className="text-xl font-bold mt-1">{fmtMoney(statement.totalCredit, sym)}</div>
            </div>
            <div className="ufc-card p-4 bg-[#0B0B0D] text-white border-[#C9A227]">
              <div className="text-xs uppercase text-[#E8CC6E] font-semibold">
                Closing {partyType === 'customer' ? 'Receivable' : 'Payable'} Balance
              </div>
              <div className="text-xl font-bold mt-1">
                {fmtMoney(statement.closingBalance, sym)}
              </div>
            </div>
          </div>

          {canPay && partyId && (
            <form
              onSubmit={submitQuickPay}
              className="ufc-card p-4 flex flex-wrap gap-3 items-end bg-[#FAF7F0]"
            >
              <div className="flex-1 min-w-[160px]">
                <label className="block text-xs font-semibold text-[#5A5344] mb-1">
                  {partyType === 'customer' ? 'Receive Installment Amount' : 'Pay Supplier Amount'}
                </label>
                <input
                  type="number"
                  step="0.01"
                  required
                  value={payAmount}
                  onChange={(e) => setPayAmount(e.target.value)}
                  className="w-full px-3 py-2 rounded-lg border border-[#C9A227]/50 bg-white text-sm font-bold"
                  placeholder="0.00"
                />
              </div>
              <div>
                <label className="block text-xs font-semibold text-[#5A5344] mb-1">Method</label>
                <select
                  value={payMethod}
                  onChange={(e) => setPayMethod(e.target.value)}
                  className="px-3 py-2 rounded-lg border border-[#C9A227]/50 bg-white text-sm"
                >
                  <option value="cash">Cash</option>
                  <option value="bank_transfer">Bank Transfer</option>
                  <option value="cheque">Cheque</option>
                  <option value="jazzcash_easypaisa">JazzCash / EasyPaisa</option>
                </select>
              </div>
              <div className="flex-1 min-w-[180px]">
                <label className="block text-xs font-semibold text-[#5A5344] mb-1">Notes</label>
                <input
                  value={payNotes}
                  onChange={(e) => setPayNotes(e.target.value)}
                  placeholder="Installment / Cheque #..."
                  className="w-full px-3 py-2 rounded-lg border border-[#C9A227]/50 bg-white text-sm"
                />
              </div>
              <button
                type="submit"
                className="px-4 py-2 rounded-lg bg-[#0B0B0D] text-[#E8CC6E] border border-[#C9A227] font-semibold text-sm cursor-pointer"
              >
                Post Payment
              </button>
            </form>
          )}

          <div className="ufc-card overflow-hidden">
            <table className="w-full text-sm">
              <thead className="bg-[#0B0B0D] text-[#E8CC6E] text-xs uppercase">
                <tr>
                  <th className="px-4 py-3 text-left">Date</th>
                  <th className="px-4 py-3 text-left">Reference</th>
                  <th className="px-4 py-3 text-left">Description</th>
                  <th className="px-4 py-3 text-right">Debit</th>
                  <th className="px-4 py-3 text-right">Credit</th>
                  <th className="px-4 py-3 text-right">Running Balance</th>
                </tr>
              </thead>
              <tbody>
                {statement.entries.length === 0 ? (
                  <tr>
                    <td colSpan={6} className="py-8 text-center text-[#5A5344]">
                      No ledger entries in this period.
                    </td>
                  </tr>
                ) : (
                  statement.entries.map((e) => (
                    <tr key={e.id} className="border-b border-[#F4EDE0]">
                      <td className="px-4 py-3 text-xs">{e.entry_date}</td>
                      <td className="px-4 py-3 font-semibold">{e.reference_no}</td>
                      <td className="px-4 py-3 text-[#5A5344]">{e.description}</td>
                      <td className="px-4 py-3 text-right">
                        {e.debit > 0 ? fmtMoney(e.debit, sym) : '—'}
                      </td>
                      <td className="px-4 py-3 text-right">
                        {e.credit > 0 ? fmtMoney(e.credit, sym) : '—'}
                      </td>
                      <td className="px-4 py-3 text-right font-bold text-[#7A5C12]">
                        {fmtMoney(e.running_balance, sym)}
                      </td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>
        </div>
      )}
    </div>
  );
}

export function PaymentsPage({ user, settings }) {
  const [payments, setPayments] = useState([]);
  const [customers, setCustomers] = useState([]);
  const [suppliers, setSuppliers] = useState([]);
  const [form, setForm] = useState({
    partyType: 'customer',
    partyId: '',
    amount: '',
    paymentMethod: 'cash',
    referenceNo: '',
    paymentDate: new Date().toISOString().slice(0, 10),
    notes: '',
  });
  const canManage = hasPerm(user, 'manage_payments');
  const sym = settings?.currency_symbol || 'Rs.';

  const load = async () => {
    const [pays, custs, sups] = await Promise.all([
      apiFetch('/payments'),
      apiFetch('/customers'),
      apiFetch('/suppliers'),
    ]);
    setPayments(pays);
    setCustomers(custs);
    setSuppliers(sups);
    if (!form.partyId && custs.length) {
      setForm((f) => ({ ...f, partyId: custs[0].id }));
    }
  };
  useEffect(() => {
    load();
  }, []);

  const partyList = form.partyType === 'customer' ? customers : suppliers;

  const submit = async (e) => {
    e.preventDefault();
    try {
      await apiFetch('/payments', { method: 'POST', body: form });
      setForm({ ...form, amount: '', referenceNo: '', notes: '' });
      load();
    } catch (err) {
      alert(err.message);
    }
  };

  return (
    <div>
      <ModuleBanner
        title="Payment & Installment Management"
        subtitle="Record customer credit installments & supplier bill payments"
      />
      <div className="grid lg:grid-cols-12 gap-6">
        {canManage && (
          <form onSubmit={submit} className="lg:col-span-4 ufc-card p-5 space-y-3 h-fit">
            <h2 className="font-royal text-lg font-bold flex items-center gap-2">
              <Wallet className="w-4 h-4 text-[#9A7414]" /> Record Payment
            </h2>
            <Field label="Party Type">
              <select
                value={form.partyType}
                onChange={(e) => {
                  const pt = e.target.value;
                  const firstId = pt === 'customer' ? customers[0]?.id || '' : suppliers[0]?.id || '';
                  setForm({ ...form, partyType: pt, partyId: firstId });
                }}
                className="w-full px-3 py-2 rounded-lg border border-[#C9A227]/50 text-sm"
              >
                <option value="customer">Customer Receipt (Inward)</option>
                <option value="supplier">Supplier Payment (Outward)</option>
              </select>
            </Field>
            <Field label={form.partyType === 'customer' ? 'Customer' : 'Supplier'}>
              <select
                value={form.partyId}
                onChange={(e) => setForm({ ...form, partyId: Number(e.target.value) })}
                className="w-full px-3 py-2 rounded-lg border border-[#C9A227]/50 text-sm"
              >
                {partyList.map((p) => (
                  <option key={p.id} value={p.id}>
                    {p.name} (Bal: {fmtMoney(p.current_balance, sym)})
                  </option>
                ))}
              </select>
            </Field>
            <div className="grid grid-cols-2 gap-2">
              <Field label="Amount *">
                <input
                  type="number"
                  step="0.01"
                  required
                  value={form.amount}
                  onChange={(e) => setForm({ ...form, amount: e.target.value })}
                  className="w-full px-3 py-2 rounded-lg border border-[#C9A227]/50 text-sm font-bold"
                />
              </Field>
              <Field label="Date">
                <input
                  type="date"
                  value={form.paymentDate}
                  onChange={(e) => setForm({ ...form, paymentDate: e.target.value })}
                  className="w-full px-3 py-2 rounded-lg border border-[#C9A227]/50 text-sm"
                />
              </Field>
            </div>
            <Field label="Method">
              <select
                value={form.paymentMethod}
                onChange={(e) => setForm({ ...form, paymentMethod: e.target.value })}
                className="w-full px-3 py-2 rounded-lg border border-[#C9A227]/50 text-sm"
              >
                <option value="cash">Cash</option>
                <option value="bank_transfer">Bank Transfer</option>
                <option value="cheque">Cheque</option>
                <option value="jazzcash_easypaisa">JazzCash / EasyPaisa</option>
              </select>
            </Field>
            <Field label="Reference / Slip #">
              <input
                value={form.referenceNo}
                onChange={(e) => setForm({ ...form, referenceNo: e.target.value })}
                className="w-full px-3 py-2 rounded-lg border border-[#C9A227]/50 text-sm"
              />
            </Field>
            <Field label="Notes">
              <input
                value={form.notes}
                onChange={(e) => setForm({ ...form, notes: e.target.value })}
                className="w-full px-3 py-2 rounded-lg border border-[#C9A227]/50 text-sm"
              />
            </Field>
            <button
              type="submit"
              className="w-full py-2.5 rounded-lg bg-[#0B0B0D] text-[#E8CC6E] border border-[#C9A227] font-semibold text-sm cursor-pointer"
            >
              Post Payment to Ledger
            </button>
          </form>
        )}

        <div className={`${canManage ? 'lg:col-span-8' : 'lg:col-span-12'} ufc-card overflow-hidden`}>
          <table className="w-full text-sm">
            <thead className="bg-[#0B0B0D] text-[#E8CC6E] text-xs uppercase">
              <tr>
                <th className="px-4 py-3 text-left">Payment #</th>
                <th className="px-4 py-3 text-left">Date</th>
                <th className="px-4 py-3 text-left">Party</th>
                <th className="px-4 py-3 text-left">Method</th>
                <th className="px-4 py-3 text-right">Amount</th>
              </tr>
            </thead>
            <tbody>
              {payments.map((p) => (
                <tr key={p.id} className="border-b border-[#F4EDE0]">
                  <td className="px-4 py-3 font-semibold">{p.payment_number}</td>
                  <td className="px-4 py-3 text-xs">{p.payment_date}</td>
                  <td className="px-4 py-3">
                    <span className="text-[10px] uppercase font-bold px-1.5 py-0.5 rounded bg-[#FAF7F0] border border-[#C9A227]/40 mr-2">
                      {p.party_type}
                    </span>
                    {p.party_name}
                  </td>
                  <td className="px-4 py-3 text-xs uppercase">
                    {p.payment_method.replace(/_/g, ' ')}
                  </td>
                  <td className="px-4 py-3 text-right font-bold text-[#7A5C12]">
                    {fmtMoney(p.amount, sym)}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
}

export function ExpensesPage({ user, settings }) {
  const [expenses, setExpenses] = useState([]);
  const [form, setForm] = useState({
    category: 'Showroom Rent',
    title: '',
    amount: '',
    expenseDate: new Date().toISOString().slice(0, 10),
    paymentMethod: 'cash',
    notes: '',
  });
  const canManage = hasPerm(user, 'manage_expenses');
  const sym = settings?.currency_symbol || 'Rs.';

  const load = () => apiFetch('/expenses').then(setExpenses);
  useEffect(() => {
    load();
  }, []);

  const submit = async (e) => {
    e.preventDefault();
    await apiFetch('/expenses', { method: 'POST', body: form });
    setForm({ ...form, title: '', amount: '', notes: '' });
    load();
  };

  const total = expenses.reduce((s, e) => s + Number(e.amount || 0), 0);

  return (
    <div>
      <ModuleBanner
        title="Operating Expenses Management"
        subtitle="Track showroom rent, staff salaries, utilities, packaging & transport expenses"
      />
      <div className="grid lg:grid-cols-12 gap-6">
        {canManage && (
          <form onSubmit={submit} className="lg:col-span-4 ufc-card p-5 space-y-3 h-fit">
            <h2 className="font-royal text-lg font-bold flex items-center gap-2">
              <Plus className="w-4 h-4 text-[#9A7414]" /> Record Expense
            </h2>
            <Field label="Category">
              <select
                value={form.category}
                onChange={(e) => setForm({ ...form, category: e.target.value })}
                className="w-full px-3 py-2 rounded-lg border border-[#C9A227]/50 text-sm"
              >
                <option>Showroom Rent</option>
                <option>Warehouse Rent</option>
                <option>Staff Salaries</option>
                <option>Electricity &amp; Utilities</option>
                <option>Packaging &amp; Cartons</option>
                <option>Local Transport</option>
                <option>Hospitality &amp; Misc</option>
              </select>
            </Field>
            <Field label="Description / Title *">
              <input
                required
                value={form.title}
                onChange={(e) => setForm({ ...form, title: e.target.value })}
                className="w-full px-3 py-2 rounded-lg border border-[#C9A227]/50 text-sm"
              />
            </Field>
            <div className="grid grid-cols-2 gap-2">
              <Field label="Amount *">
                <input
                  type="number"
                  step="0.01"
                  required
                  value={form.amount}
                  onChange={(e) => setForm({ ...form, amount: e.target.value })}
                  className="w-full px-3 py-2 rounded-lg border border-[#C9A227]/50 text-sm font-bold"
                />
              </Field>
              <Field label="Date">
                <input
                  type="date"
                  value={form.expenseDate}
                  onChange={(e) => setForm({ ...form, expenseDate: e.target.value })}
                  className="w-full px-3 py-2 rounded-lg border border-[#C9A227]/50 text-sm"
                />
              </Field>
            </div>
            <button
              type="submit"
              className="w-full py-2.5 rounded-lg bg-[#0B0B0D] text-[#E8CC6E] border border-[#C9A227] font-semibold text-sm cursor-pointer"
            >
              Save Expense
            </button>
          </form>
        )}

        <div className={`${canManage ? 'lg:col-span-8' : 'lg:col-span-12'} space-y-4`}>
          <div className="ufc-card p-4 flex justify-between items-center bg-[#0B0B0D] text-white border-[#C9A227]">
            <span className="text-xs uppercase tracking-wider text-[#E8CC6E]">
              Total Recorded Expenses
            </span>
            <span className="font-royal text-xl font-bold">{fmtMoney(total, sym)}</span>
          </div>
          <div className="ufc-card overflow-hidden">
            <table className="w-full text-sm">
              <thead className="bg-[#0B0B0D] text-[#E8CC6E] text-xs uppercase">
                <tr>
                  <th className="px-4 py-3 text-left">Expense #</th>
                  <th className="px-4 py-3 text-left">Date</th>
                  <th className="px-4 py-3 text-left">Category</th>
                  <th className="px-4 py-3 text-left">Title</th>
                  <th className="px-4 py-3 text-right">Amount</th>
                </tr>
              </thead>
              <tbody>
                {expenses.map((ex) => (
                  <tr key={ex.id} className="border-b border-[#F4EDE0]">
                    <td className="px-4 py-3 font-semibold">{ex.expense_number}</td>
                    <td className="px-4 py-3 text-xs">{ex.expense_date}</td>
                    <td className="px-4 py-3 text-xs font-semibold text-[#7A5C12]">{ex.category}</td>
                    <td className="px-4 py-3">{ex.title}</td>
                    <td className="px-4 py-3 text-right font-bold">{fmtMoney(ex.amount, sym)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      </div>
    </div>
  );
}

export function ProfitLossPage({ settings }) {
  const [fromDate, setFromDate] = useState('');
  const [toDate, setToDate] = useState('');
  const [pnl, setPnl] = useState(null);
  const sym = settings?.currency_symbol || 'Rs.';

  useEffect(() => {
    const qs = new URLSearchParams();
    if (fromDate) qs.set('fromDate', fromDate);
    if (toDate) qs.set('toDate', toDate);
    apiFetch(`/profit-loss?${qs.toString()}`).then(setPnl);
  }, [fromDate, toDate]);

  return (
    <div>
      <ModuleBanner
        title="Profit & Loss Statement (Admin Confidential)"
        subtitle="Accurate financial P&L using immutable historical landed costs, breakage losses & expenses"
        actions={
          <div className="flex gap-2">
            <button
              onClick={() =>
                openAuthorizedPdf(`/reports/profit_loss/pdf?fromDate=${fromDate}&toDate=${toDate}`)
              }
              className="px-3.5 py-2 rounded-lg bg-[#C9A227] text-[#0B0B0D] font-semibold text-xs inline-flex items-center gap-1.5 cursor-pointer"
            >
              <FileText className="w-4 h-4" /> P&amp;L PDF
            </button>
            <button
              onClick={() =>
                downloadAuthorizedFile(
                  `/reports/profit_loss/excel?fromDate=${fromDate}&toDate=${toDate}`,
                  'ufc-profit-loss.xlsx'
                )
              }
              className="px-3.5 py-2 rounded-lg bg-[#141418] text-[#E8CC6E] border border-[#C9A227] font-semibold text-xs inline-flex items-center gap-1.5 cursor-pointer"
            >
              <FileSpreadsheet className="w-4 h-4" /> Excel
            </button>
          </div>
        }
      />

      <div className="ufc-card p-4 mb-5 flex flex-wrap gap-4 items-end text-sm">
        <div>
          <label className="block text-xs font-semibold text-[#5A5344] mb-1">From Date</label>
          <input
            type="date"
            value={fromDate}
            onChange={(e) => setFromDate(e.target.value)}
            className="px-3 py-2 rounded-lg border border-[#C9A227]/40"
          />
        </div>
        <div>
          <label className="block text-xs font-semibold text-[#5A5344] mb-1">To Date</label>
          <input
            type="date"
            value={toDate}
            onChange={(e) => setToDate(e.target.value)}
            className="px-3 py-2 rounded-lg border border-[#C9A227]/40"
          />
        </div>
      </div>

      {pnl && (
        <div className="grid lg:grid-cols-12 gap-6">
          <div className="lg:col-span-7 ufc-card p-6 space-y-3">
            <h2 className="font-royal text-xl font-bold text-[#0B0B0D] flex items-center gap-2">
              <Crown className="w-5 h-5 text-[#C9A227]" /> Income Statement
            </h2>
            <div className="divide-y divide-[#F4EDE0] text-sm">
              <PnlRow label="Gross Sales (Net of Invoice Discounts)" value={fmtMoney(pnl.grossSales, sym)} />
              <PnlRow label="Less: Customer Returns" value={`- ${fmtMoney(pnl.returnedSales, sym)}`} muted />
              <PnlRow label="Net Sales Revenue" value={fmtMoney(pnl.netSales, sym)} bold />
              <PnlRow
                label="Less: Cost of Goods Sold (Historical Landed Cost)"
                value={`- ${fmtMoney(pnl.netCogs, sym)}`}
                muted
              />
              <PnlRow
                label={`Gross Profit (${pnl.grossMarginPct}% Margin)`}
                value={fmtMoney(pnl.grossProfit, sym)}
                bold
                gold
              />
              <PnlRow
                label="Less: Damaged / Broken Crockery Write-Offs"
                value={`- ${fmtMoney(pnl.breakageLoss, sym)}`}
                danger
              />
              <PnlRow
                label="Less: Operating Expenses"
                value={`- ${fmtMoney(pnl.totalExpenses, sym)}`}
                danger
              />
            </div>
            <div className="p-4 rounded-xl bg-[#0B0B0D] text-white border border-[#C9A227] flex justify-between items-center mt-4">
              <div>
                <div className="text-xs uppercase text-[#E8CC6E]">Net Operating Profit</div>
                <div className="text-xs text-[#FAF7F0]/70">Net Margin: {pnl.netMarginPct}%</div>
              </div>
              <div className="font-royal text-2xl font-bold text-[#E8CC6E]">
                {fmtMoney(pnl.netProfit, sym)}
              </div>
            </div>
          </div>

          <div className="lg:col-span-5 ufc-card p-6 space-y-4">
            <h3 className="font-royal text-lg font-bold text-[#0B0B0D]">
              Expenses by Category
            </h3>
            {pnl.expensesByCategory.length === 0 ? (
              <p className="text-sm text-[#5A5344]">No operating expenses in this period.</p>
            ) : (
              <div className="space-y-2.5 text-sm">
                {pnl.expensesByCategory.map((c) => (
                  <div key={c.category} className="flex justify-between p-2.5 rounded-lg bg-[#FAF7F0] border border-[#C9A227]/30">
                    <span className="font-medium">{c.category}</span>
                    <span className="font-bold">{fmtMoney(c.total, sym)}</span>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>
      )}
    </div>
  );
}

export function ReportsPage({ user, settings }) {
  const canProfit = hasPerm(user, 'view_profit');
  const [reportType, setReportType] = useState('sales');
  const [fromDate, setFromDate] = useState('');
  const [toDate, setToDate] = useState('');
  const [partyId, setPartyId] = useState('');
  const [customers, setCustomers] = useState([]);
  const [suppliers, setSuppliers] = useState([]);
  const [data, setData] = useState(null);
  const sym = settings?.currency_symbol || 'Rs.';

  useEffect(() => {
    apiFetch('/customers').then(setCustomers);
    apiFetch('/suppliers').then(setSuppliers);
  }, []);

  const reportOptions = [
    { id: 'sales', label: 'Sales Report' },
    { id: 'purchases', label: 'Purchase Report' },
    { id: 'inventory', label: 'Inventory Report' },
    { id: 'customer_statement', label: 'Customer Statement' },
    { id: 'supplier_statement', label: 'Supplier Statement' },
    { id: 'payments', label: 'Payment Report' },
    { id: 'expenses', label: 'Expense Report' },
    ...(canProfit ? [{ id: 'profit_loss', label: 'Profit & Loss Report (Admin)' }] : []),
  ];

  const loadReport = async () => {
    const qs = new URLSearchParams();
    if (fromDate) qs.set('fromDate', fromDate);
    if (toDate) qs.set('toDate', toDate);
    if (partyId) qs.set('partyId', partyId);
    try {
      const res = await apiFetch(`/reports/${reportType}?${qs.toString()}`);
      setData(res);
    } catch (err) {
      alert(err.message);
    }
  };

  useEffect(() => {
    if (reportType === 'customer_statement' && !partyId && customers.length) {
      setPartyId(String(customers[0].id));
      return;
    }
    if (reportType === 'supplier_statement' && !partyId && suppliers.length) {
      setPartyId(String(suppliers[0].id));
      return;
    }
    loadReport();
  }, [reportType, fromDate, toDate, partyId]);

  const qsString = `fromDate=${fromDate}&toDate=${toDate}&partyId=${partyId}`;

  return (
    <div>
      <ModuleBanner
        title="Reports & Business Documents"
        subtitle="Preview and export branded PDF reports & styled Excel (.xlsx) workbooks offline"
        actions={
          <div className="flex gap-2">
            <button
              onClick={() => openAuthorizedPdf(`/reports/${reportType}/pdf?${qsString}`)}
              className="px-4 py-2 rounded-lg bg-[#C9A227] text-[#0B0B0D] font-semibold text-xs inline-flex items-center gap-1.5 cursor-pointer"
            >
              <FileText className="w-4 h-4" /> Export PDF
            </button>
            <button
              onClick={() =>
                downloadAuthorizedFile(
                  `/reports/${reportType}/excel?${qsString}`,
                  `ufc-${reportType}-report.xlsx`
                )
              }
              className="px-4 py-2 rounded-lg bg-[#141418] text-[#E8CC6E] border border-[#C9A227] font-semibold text-xs inline-flex items-center gap-1.5 cursor-pointer"
            >
              <Download className="w-4 h-4" /> Export Excel (.xlsx)
            </button>
          </div>
        }
      />

      <div className="ufc-card p-4 mb-5 grid sm:grid-cols-4 gap-3 text-sm">
        <div>
          <label className="block text-xs font-semibold text-[#5A5344] mb-1">Report Type</label>
          <select
            value={reportType}
            onChange={(e) => {
              setPartyId('');
              setReportType(e.target.value);
            }}
            className="w-full px-3 py-2 rounded-lg border border-[#C9A227]/50 bg-[#FAF7F0] font-semibold"
          >
            {reportOptions.map((o) => (
              <option key={o.id} value={o.id}>
                {o.label}
              </option>
            ))}
          </select>
        </div>

        {(reportType === 'customer_statement' || reportType === 'supplier_statement') && (
          <div>
            <label className="block text-xs font-semibold text-[#5A5344] mb-1">
              {reportType === 'customer_statement' ? 'Customer' : 'Supplier'}
            </label>
            <select
              value={partyId}
              onChange={(e) => setPartyId(e.target.value)}
              className="w-full px-3 py-2 rounded-lg border border-[#C9A227]/50 bg-[#FAF7F0]"
            >
              {(reportType === 'customer_statement' ? customers : suppliers).map((p) => (
                <option key={p.id} value={p.id}>
                  {p.name}
                </option>
              ))}
            </select>
          </div>
        )}

        <div>
          <label className="block text-xs font-semibold text-[#5A5344] mb-1">From Date</label>
          <input
            type="date"
            value={fromDate}
            onChange={(e) => setFromDate(e.target.value)}
            className="w-full px-3 py-2 rounded-lg border border-[#C9A227]/40"
          />
        </div>
        <div>
          <label className="block text-xs font-semibold text-[#5A5344] mb-1">To Date</label>
          <input
            type="date"
            value={toDate}
            onChange={(e) => setToDate(e.target.value)}
            className="w-full px-3 py-2 rounded-lg border border-[#C9A227]/40"
          />
        </div>
      </div>

      {data && (
        <div className="ufc-card overflow-hidden">
          <div className="px-4 py-3 bg-[#FAF7F0] border-b border-[#C9A227]/35 font-royal font-bold text-[#0B0B0D]">
            {data.title} ({data.rows.length} records)
          </div>
          <div className="overflow-x-auto">
            <table className="w-full text-sm">
              <thead className="bg-[#0B0B0D] text-[#E8CC6E] text-xs uppercase">
                <tr>
                  {data.columns.map((c) => (
                    <th
                      key={c.key}
                      className={`px-4 py-3 ${c.isCurrency || c.isNumber ? 'text-right' : 'text-left'}`}
                    >
                      {c.label}
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {data.rows.length === 0 ? (
                  <tr>
                    <td colSpan={data.columns.length} className="py-8 text-center text-[#5A5344]">
                      No records match this filter.
                    </td>
                  </tr>
                ) : (
                  data.rows.map((r, idx) => (
                    <tr key={idx} className="border-b border-[#F4EDE0]">
                      {data.columns.map((c) => (
                        <td
                          key={c.key}
                          className={`px-4 py-2.5 ${
                            c.isCurrency || c.isNumber ? 'text-right font-medium' : 'text-left'
                          }`}
                        >
                          {c.isCurrency ? fmtMoney(r[c.key], sym) : r[c.key] ?? ''}
                        </td>
                      ))}
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>
        </div>
      )}
    </div>
  );
}

function PnlRow({ label, value, bold = false, muted = false, gold = false, danger = false }) {
  return (
    <div className="py-2.5 flex justify-between items-center">
      <span className={`${bold ? 'font-bold text-[#0B0B0D]' : muted ? 'text-[#5A5344]' : ''}`}>
        {label}
      </span>
      <span
        className={`${bold ? 'font-bold' : 'font-medium'} ${
          gold ? 'text-[#7A5C12]' : danger ? 'text-[#8B2635]' : ''
        }`}
      >
        {value}
      </span>
    </div>
  );
}

function Field({ label, children }) {
  return (
    <div>
      <label className="block text-xs font-semibold uppercase tracking-wider text-[#5A5344] mb-1">
        {label}
      </label>
      {children}
    </div>
  );
}
