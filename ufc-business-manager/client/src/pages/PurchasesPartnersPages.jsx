import React, { useEffect, useState } from 'react';
import { Eye, Plus, Tag, Trash2 } from 'lucide-react';
import { apiFetch, fmtMoney, hasPerm } from '../api.js';
import { ModuleBanner, StatusBadge } from '../components/RoyalOrnament.jsx';

export function SuppliersPage({ user, settings, onOpenLedger }) {
  const [suppliers, setSuppliers] = useState([]);
  const [editing, setEditing] = useState(null);
  const canManage = hasPerm(user, 'manage_suppliers');
  const sym = settings?.currency_symbol || 'Rs.';

  const load = () => apiFetch('/suppliers').then(setSuppliers);
  useEffect(() => {
    load();
  }, []);

  const save = async (e) => {
    e.preventDefault();
    if (editing.id) {
      await apiFetch(`/suppliers/${editing.id}`, { method: 'PUT', body: editing });
    } else {
      await apiFetch('/suppliers', { method: 'POST', body: editing });
    }
    setEditing(null);
    load();
  };

  return (
    <div>
      <ModuleBanner
        title="Supplier Management"
        subtitle="Manage crockery importers, container vendors & payable balances"
        actions={
          canManage && (
            <button
              onClick={() =>
                setEditing({
                  name: '',
                  company_name: '',
                  phone: '',
                  email: '',
                  address: '',
                  opening_balance: 0,
                  notes: '',
                })
              }
              className="px-4 py-2 rounded-lg bg-[#C9A227] text-[#0B0B0D] font-semibold text-sm inline-flex items-center gap-2 cursor-pointer"
            >
              <Plus className="w-4 h-4" /> Add Supplier
            </button>
          )
        }
      />

      <div className="ufc-card overflow-hidden">
        <table className="w-full text-sm">
          <thead className="bg-[#0B0B0D] text-[#E8CC6E] text-xs uppercase">
            <tr>
              <th className="px-4 py-3 text-left">Supplier / Company</th>
              <th className="px-4 py-3 text-left">Contact</th>
              <th className="px-4 py-3 text-left">Address</th>
              <th className="px-4 py-3 text-right">Payable Balance</th>
              <th className="px-4 py-3 text-right">Actions</th>
            </tr>
          </thead>
          <tbody>
            {suppliers.map((s) => (
              <tr key={s.id} className="border-b border-[#F4EDE0]">
                <td className="px-4 py-3">
                  <div className="font-semibold text-[#0B0B0D]">{s.name}</div>
                  <div className="text-xs text-[#5A5344]">{s.company_name}</div>
                </td>
                <td className="px-4 py-3 text-xs text-[#5A5344]">
                  <div>{s.phone}</div>
                  <div>{s.email}</div>
                </td>
                <td className="px-4 py-3 text-xs text-[#5A5344]">{s.address}</td>
                <td className="px-4 py-3 text-right font-bold text-[#7A5C12]">
                  {fmtMoney(s.current_balance, sym)}
                </td>
                <td className="px-4 py-3 text-right space-x-2">
                  <button
                    onClick={() => onOpenLedger('supplier_ledger', s.id)}
                    className="px-2.5 py-1 rounded border border-[#C9A227]/50 text-xs font-semibold text-[#7A5C12] hover:bg-[#FAF7F0] cursor-pointer"
                  >
                    Ledger
                  </button>
                  {canManage && (
                    <button
                      onClick={() => setEditing({ ...s })}
                      className="px-2.5 py-1 rounded border border-[#0B0B0D]/20 text-xs font-semibold cursor-pointer"
                    >
                      Edit
                    </button>
                  )}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>

      {editing && (
        <div className="fixed inset-0 z-50 bg-black/60 flex items-center justify-center p-4">
          <form
            onSubmit={save}
            className="bg-white rounded-xl border-2 border-[#C9A227] max-w-lg w-full p-6 space-y-3"
          >
            <h2 className="font-royal text-xl font-bold">
              {editing.id ? 'Edit Supplier' : 'New Supplier'}
            </h2>
            <div className="grid sm:grid-cols-2 gap-3 text-sm">
              <Field label="Contact Name *">
                <input
                  required
                  value={editing.name}
                  onChange={(e) => setEditing({ ...editing, name: e.target.value })}
                  className="w-full px-3 py-2 rounded-lg border border-[#C9A227]/50"
                />
              </Field>
              <Field label="Company Name">
                <input
                  value={editing.company_name}
                  onChange={(e) => setEditing({ ...editing, company_name: e.target.value })}
                  className="w-full px-3 py-2 rounded-lg border border-[#C9A227]/50"
                />
              </Field>
              <Field label="Phone">
                <input
                  value={editing.phone}
                  onChange={(e) => setEditing({ ...editing, phone: e.target.value })}
                  className="w-full px-3 py-2 rounded-lg border border-[#C9A227]/50"
                />
              </Field>
              <Field label="Email">
                <input
                  value={editing.email}
                  onChange={(e) => setEditing({ ...editing, email: e.target.value })}
                  className="w-full px-3 py-2 rounded-lg border border-[#C9A227]/50"
                />
              </Field>
              <div className="sm:col-span-2">
                <Field label="Address">
                  <input
                    value={editing.address}
                    onChange={(e) => setEditing({ ...editing, address: e.target.value })}
                    className="w-full px-3 py-2 rounded-lg border border-[#C9A227]/50"
                  />
                </Field>
              </div>
              {!editing.id && (
                <Field label="Opening Payable Balance">
                  <input
                    type="number"
                    step="0.01"
                    value={editing.opening_balance}
                    onChange={(e) =>
                      setEditing({ ...editing, opening_balance: Number(e.target.value) })
                    }
                    className="w-full px-3 py-2 rounded-lg border border-[#C9A227]/50"
                  />
                </Field>
              )}
            </div>
            <div className="flex justify-end gap-2 pt-3">
              <button
                type="button"
                onClick={() => setEditing(null)}
                className="px-4 py-2 rounded-lg border border-[#C9A227]/50 text-sm cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="submit"
                className="px-5 py-2 rounded-lg bg-[#0B0B0D] text-[#E8CC6E] border border-[#C9A227] text-sm font-semibold cursor-pointer"
              >
                Save Supplier
              </button>
            </div>
          </form>
        </div>
      )}
    </div>
  );
}

export function PurchasesPage({ user, settings }) {
  const [purchases, setPurchases] = useState([]);
  const [suppliers, setSuppliers] = useState([]);
  const [products, setProducts] = useState([]);
  const [creating, setCreating] = useState(false);
  const [detail, setDetail] = useState(null);

  const [form, setForm] = useState({
    supplierId: '',
    purchaseDate: new Date().toISOString().slice(0, 10),
    paidAmount: 0,
    paymentMethod: 'cash',
    notes: '',
    items: [{ product_id: '', quantity: 1, unit_purchase_cost: 0 }],
    expenses: [{ expense_label: 'Freight / Transport', amount: 0 }],
  });

  const canCosts = hasPerm(user, 'view_costs');
  const canPurchase = hasPerm(user, 'manage_purchases');
  const sym = settings?.currency_symbol || 'Rs.';

  const load = async () => {
    const [purs, sups, prods] = await Promise.all([
      apiFetch('/purchases'),
      apiFetch('/suppliers'),
      apiFetch('/products'),
    ]);
    setPurchases(purs);
    setSuppliers(sups);
    setProducts(prods);
    if (sups.length && !form.supplierId) {
      setForm((f) => ({
        ...f,
        supplierId: sups[0].id,
        items: [
          {
            product_id: prods[0]?.id || '',
            quantity: 1,
            unit_purchase_cost: prods[0]?.purchase_cost || 0,
          },
        ],
      }));
    }
  };
  useEffect(() => {
    load();
  }, []);

  const subtotal = form.items.reduce(
    (s, it) => s + Number(it.quantity || 0) * Number(it.unit_purchase_cost || 0),
    0
  );
  const expTotal = form.expenses.reduce((s, e) => s + Number(e.amount || 0), 0);
  const grandTotal = subtotal + expTotal;

  const submitPurchase = async (e) => {
    e.preventDefault();
    try {
      await apiFetch('/purchases', { method: 'POST', body: form });
      setCreating(false);
      load();
    } catch (err) {
      alert(err.message);
    }
  };

  const viewDetail = async (id) => {
    const d = await apiFetch(`/purchases/${id}`);
    setDetail(d);
  };

  return (
    <div>
      <ModuleBanner
        title="Purchase & Landed Cost Management"
        subtitle="Record supplier purchases, allocate freight/customs expenses & auto-calculate landed cost"
        actions={
          canPurchase && (
            <button
              onClick={() => setCreating(!creating)}
              className="px-4 py-2 rounded-lg bg-[#C9A227] text-[#0B0B0D] font-semibold text-sm inline-flex items-center gap-2 cursor-pointer"
            >
              <Plus className="w-4 h-4" /> {creating ? 'Close Form' : 'New Purchase Bill'}
            </button>
          )
        }
      />

      {creating && (
        <form onSubmit={submitPurchase} className="ufc-card p-6 mb-6 space-y-5">
          <h2 className="font-royal text-xl font-bold text-[#0B0B0D]">
            New Supplier Purchase &amp; Landed Cost Entry
          </h2>
          <div className="grid sm:grid-cols-3 gap-4 text-sm">
            <Field label="Supplier *">
              <select
                value={form.supplierId}
                onChange={(e) => setForm({ ...form, supplierId: Number(e.target.value) })}
                className="w-full px-3 py-2 rounded-lg border border-[#C9A227]/50"
              >
                {suppliers.map((s) => (
                  <option key={s.id} value={s.id}>
                    {s.name} ({s.company_name})
                  </option>
                ))}
              </select>
            </Field>
            <Field label="Purchase Date *">
              <input
                type="date"
                value={form.purchaseDate}
                onChange={(e) => setForm({ ...form, purchaseDate: e.target.value })}
                className="w-full px-3 py-2 rounded-lg border border-[#C9A227]/50"
              />
            </Field>
            <Field label="Payment Method">
              <select
                value={form.paymentMethod}
                onChange={(e) => setForm({ ...form, paymentMethod: e.target.value })}
                className="w-full px-3 py-2 rounded-lg border border-[#C9A227]/50"
              >
                <option value="cash">Cash</option>
                <option value="bank_transfer">Bank Transfer</option>
                <option value="cheque">Cheque</option>
              </select>
            </Field>
          </div>

          <div>
            <div className="flex justify-between items-center mb-2">
              <h3 className="text-xs font-bold uppercase tracking-wider text-[#7A5C12]">
                Purchase Items
              </h3>
              <button
                type="button"
                onClick={() =>
                  setForm({
                    ...form,
                    items: [
                      ...form.items,
                      {
                        product_id: products[0]?.id || '',
                        quantity: 1,
                        unit_purchase_cost: products[0]?.purchase_cost || 0,
                      },
                    ],
                  })
                }
                className="text-xs font-semibold text-[#7A5C12] underline cursor-pointer"
              >
                + Add Item Row
              </button>
            </div>
            <div className="space-y-2">
              {form.items.map((it, idx) => {
                const lineVal = Number(it.quantity || 0) * Number(it.unit_purchase_cost || 0);
                const allocShare = subtotal > 0 ? (lineVal / subtotal) * expTotal : 0;
                const estLanded =
                  Number(it.quantity || 0) > 0
                    ? Number(it.unit_purchase_cost || 0) + allocShare / Number(it.quantity || 1)
                    : 0;
                return (
                  <div key={idx} className="grid sm:grid-cols-12 gap-2 items-center text-sm bg-[#FAF7F0] p-2.5 rounded-lg border border-[#C9A227]/30">
                    <div className="sm:col-span-5">
                      <select
                        value={it.product_id}
                        onChange={(e) => {
                          const pid = Number(e.target.value);
                          const p = products.find((x) => x.id === pid);
                          const next = [...form.items];
                          next[idx] = {
                            ...next[idx],
                            product_id: pid,
                            unit_purchase_cost: p?.purchase_cost || 0,
                          };
                          setForm({ ...form, items: next });
                        }}
                        className="w-full px-2.5 py-1.5 rounded border border-[#C9A227]/40 bg-white"
                      >
                        {products.map((p) => (
                          <option key={p.id} value={p.id}>
                            {p.name} ({p.sku})
                          </option>
                        ))}
                      </select>
                    </div>
                    <div className="sm:col-span-2">
                      <input
                        type="number"
                        min="1"
                        placeholder="Qty"
                        value={it.quantity}
                        onChange={(e) => {
                          const next = [...form.items];
                          next[idx].quantity = Number(e.target.value);
                          setForm({ ...form, items: next });
                        }}
                        className="w-full px-2.5 py-1.5 rounded border border-[#C9A227]/40 bg-white"
                      />
                    </div>
                    <div className="sm:col-span-2">
                      <input
                        type="number"
                        step="0.01"
                        placeholder="Unit Cost"
                        value={it.unit_purchase_cost}
                        onChange={(e) => {
                          const next = [...form.items];
                          next[idx].unit_purchase_cost = Number(e.target.value);
                          setForm({ ...form, items: next });
                        }}
                        className="w-full px-2.5 py-1.5 rounded border border-[#C9A227]/40 bg-white"
                      />
                    </div>
                    <div className="sm:col-span-2 text-xs text-[#7A5C12] font-semibold">
                      Est. Landed: {fmtMoney(estLanded.toFixed(2), sym)}
                    </div>
                    <div className="sm:col-span-1 text-right">
                      {form.items.length > 1 && (
                        <button
                          type="button"
                          onClick={() =>
                            setForm({
                              ...form,
                              items: form.items.filter((_, i) => i !== idx),
                            })
                          }
                          className="text-[#8B2635] cursor-pointer"
                        >
                          <Trash2 className="w-4 h-4" />
                        </button>
                      )}
                    </div>
                  </div>
                );
              })}
            </div>
          </div>

          <div>
            <div className="flex justify-between items-center mb-2">
              <h3 className="text-xs font-bold uppercase tracking-wider text-[#7A5C12]">
                Additional Purchase Expenses (Freight, Customs, Packing)
              </h3>
              <button
                type="button"
                onClick={() =>
                  setForm({
                    ...form,
                    expenses: [...form.expenses, { expense_label: '', amount: 0 }],
                  })
                }
                className="text-xs font-semibold text-[#7A5C12] underline cursor-pointer"
              >
                + Add Expense
              </button>
            </div>
            <div className="space-y-2">
              {form.expenses.map((ex, idx) => (
                <div key={idx} className="grid sm:grid-cols-12 gap-2 items-center text-sm">
                  <div className="sm:col-span-7">
                    <input
                      placeholder="Expense Label (e.g., Freight / Customs)"
                      value={ex.expense_label}
                      onChange={(e) => {
                        const next = [...form.expenses];
                        next[idx].expense_label = e.target.value;
                        setForm({ ...form, expenses: next });
                      }}
                      className="w-full px-3 py-1.5 rounded border border-[#C9A227]/40"
                    />
                  </div>
                  <div className="sm:col-span-4">
                    <input
                      type="number"
                      step="0.01"
                      placeholder="Amount"
                      value={ex.amount}
                      onChange={(e) => {
                        const next = [...form.expenses];
                        next[idx].amount = Number(e.target.value);
                        setForm({ ...form, expenses: next });
                      }}
                      className="w-full px-3 py-1.5 rounded border border-[#C9A227]/40"
                    />
                  </div>
                  <div className="sm:col-span-1 text-right">
                    <button
                      type="button"
                      onClick={() =>
                        setForm({
                          ...form,
                          expenses: form.expenses.filter((_, i) => i !== idx),
                        })
                      }
                      className="text-[#8B2635] cursor-pointer"
                    >
                      <Trash2 className="w-4 h-4" />
                    </button>
                  </div>
                </div>
              ))}
            </div>
          </div>

          <div className="grid sm:grid-cols-4 gap-4 items-end pt-3 border-t border-[#F4EDE0]">
            <div className="text-sm">
              <div className="text-[#5A5344]">Goods Subtotal</div>
              <div className="font-bold text-lg">{fmtMoney(subtotal, sym)}</div>
            </div>
            <div className="text-sm">
              <div className="text-[#5A5344]">Grand Total (with Expenses)</div>
              <div className="font-bold text-lg text-[#7A5C12]">{fmtMoney(grandTotal, sym)}</div>
            </div>
            <Field label="Paid Now (Partial or Full)">
              <input
                type="number"
                step="0.01"
                value={form.paidAmount}
                onChange={(e) => setForm({ ...form, paidAmount: Number(e.target.value) })}
                className="w-full px-3 py-2 rounded-lg border border-[#C9A227]/50 text-sm"
              />
            </Field>
            <button
              type="submit"
              className="py-2.5 px-4 rounded-lg bg-[#0B0B0D] text-[#E8CC6E] border border-[#C9A227] font-semibold text-sm cursor-pointer"
            >
              Complete Purchase &amp; Stock-In
            </button>
          </div>
        </form>
      )}

      <div className="ufc-card overflow-hidden">
        <table className="w-full text-sm">
          <thead className="bg-[#0B0B0D] text-[#E8CC6E] text-xs uppercase">
            <tr>
              <th className="px-4 py-3 text-left">Purchase #</th>
              <th className="px-4 py-3 text-left">Date</th>
              <th className="px-4 py-3 text-left">Supplier</th>
              {canCosts && <th className="px-4 py-3 text-right">Subtotal</th>}
              {canCosts && <th className="px-4 py-3 text-right">Add. Expenses</th>}
              {canCosts && <th className="px-4 py-3 text-right">Grand Total</th>}
              {canCosts && <th className="px-4 py-3 text-right">Balance Due</th>}
              <th className="px-4 py-3 text-left">Status</th>
              <th className="px-4 py-3 text-right">Details</th>
            </tr>
          </thead>
          <tbody>
            {purchases.length === 0 ? (
              <tr>
                <td colSpan={9} className="py-8 text-center text-[#5A5344]">
                  No purchases recorded yet.
                </td>
              </tr>
            ) : (
              purchases.map((p) => (
                <tr key={p.id} className="border-b border-[#F4EDE0]">
                  <td className="px-4 py-3 font-semibold">{p.purchase_number}</td>
                  <td className="px-4 py-3 text-xs">{p.purchase_date}</td>
                  <td className="px-4 py-3">{p.supplier_name}</td>
                  {canCosts && <td className="px-4 py-3 text-right">{fmtMoney(p.subtotal, sym)}</td>}
                  {canCosts && (
                    <td className="px-4 py-3 text-right">
                      {fmtMoney(p.additional_expenses_total, sym)}
                    </td>
                  )}
                  {canCosts && (
                    <td className="px-4 py-3 text-right font-bold">{fmtMoney(p.grand_total, sym)}</td>
                  )}
                  {canCosts && (
                    <td className="px-4 py-3 text-right text-[#8B2635] font-semibold">
                      {fmtMoney(p.balance_due, sym)}
                    </td>
                  )}
                  <td className="px-4 py-3">
                    <StatusBadge status={p.payment_status} />
                  </td>
                  <td className="px-4 py-3 text-right">
                    <button
                      onClick={() => viewDetail(p.id)}
                      className="p-1.5 rounded border border-[#C9A227]/40 hover:bg-[#FAF7F0] cursor-pointer"
                    >
                      <Eye className="w-4 h-4 text-[#7A5C12]" />
                    </button>
                  </td>
                </tr>
              ))
            )}
          </tbody>
        </table>
      </div>

      {detail && (
        <div className="fixed inset-0 z-50 bg-black/60 flex items-center justify-center p-4">
          <div className="bg-white rounded-xl border-2 border-[#C9A227] max-w-2xl w-full p-6 space-y-4">
            <div className="flex justify-between items-center">
              <h3 className="font-royal text-xl font-bold">
                Purchase {detail.purchase_number} — {detail.supplier_name}
              </h3>
              <button
                onClick={() => setDetail(null)}
                className="text-sm font-semibold px-3 py-1 rounded border border-[#C9A227]/50 cursor-pointer"
              >
                Close
              </button>
            </div>
            <table className="w-full text-sm">
              <thead className="bg-[#FAF7F0] text-xs uppercase text-[#7A5C12]">
                <tr>
                  <th className="p-2 text-left">Product</th>
                  <th className="p-2 text-right">Qty</th>
                  <th className="p-2 text-right">Unit Cost</th>
                  <th className="p-2 text-right">Alloc. Expense/Unit</th>
                  <th className="p-2 text-right">Landed Cost</th>
                </tr>
              </thead>
              <tbody>
                {detail.items.map((it) => (
                  <tr key={it.id} className="border-b border-[#F4EDE0]">
                    <td className="p-2 font-medium">{it.product_name}</td>
                    <td className="p-2 text-right">{it.quantity}</td>
                    <td className="p-2 text-right">{fmtMoney(it.unit_purchase_cost, sym)}</td>
                    <td className="p-2 text-right">{fmtMoney(it.allocated_expense_per_unit, sym)}</td>
                    <td className="p-2 text-right font-bold text-[#7A5C12]">
                      {fmtMoney(it.unit_landed_cost, sym)}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}
    </div>
  );
}

export function CustomersPage({ user, settings, onOpenLedger }) {
  const [customers, setCustomers] = useState([]);
  const [editing, setEditing] = useState(null);
  const canManage = hasPerm(user, 'manage_customers');
  const sym = settings?.currency_symbol || 'Rs.';

  const load = () => apiFetch('/customers').then(setCustomers);
  useEffect(() => {
    load();
  }, []);

  const save = async (e) => {
    e.preventDefault();
    if (editing.id) {
      await apiFetch(`/customers/${editing.id}`, { method: 'PUT', body: editing });
    } else {
      await apiFetch('/customers', { method: 'POST', body: editing });
    }
    setEditing(null);
    load();
  };

  return (
    <div>
      <ModuleBanner
        title="Retailers & Customers"
        subtitle="Manage wholesale dealers, credit limits & retail showroom customers"
        actions={
          canManage && (
            <button
              onClick={() =>
                setEditing({
                  name: '',
                  business_name: '',
                  customer_type: 'retailer',
                  phone: '',
                  email: '',
                  address: '',
                  city: '',
                  credit_limit: 0,
                  opening_balance: 0,
                  notes: '',
                })
              }
              className="px-4 py-2 rounded-lg bg-[#C9A227] text-[#0B0B0D] font-semibold text-sm inline-flex items-center gap-2 cursor-pointer"
            >
              <Plus className="w-4 h-4" /> Add Customer / Retailer
            </button>
          )
        }
      />

      <div className="ufc-card overflow-hidden">
        <table className="w-full text-sm">
          <thead className="bg-[#0B0B0D] text-[#E8CC6E] text-xs uppercase">
            <tr>
              <th className="px-4 py-3 text-left">Customer / Business</th>
              <th className="px-4 py-3 text-left">Type</th>
              <th className="px-4 py-3 text-left">Phone / City</th>
              <th className="px-4 py-3 text-right">Credit Limit</th>
              <th className="px-4 py-3 text-right">Receivable Balance</th>
              <th className="px-4 py-3 text-right">Actions</th>
            </tr>
          </thead>
          <tbody>
            {customers.map((c) => (
              <tr key={c.id} className="border-b border-[#F4EDE0]">
                <td className="px-4 py-3">
                  <div className="font-semibold text-[#0B0B0D]">{c.name}</div>
                  <div className="text-xs text-[#5A5344]">{c.business_name}</div>
                </td>
                <td className="px-4 py-3">
                  <StatusBadge status={c.customer_type} />
                </td>
                <td className="px-4 py-3 text-xs text-[#5A5344]">
                  <div>{c.phone || '—'}</div>
                  <div>{c.city}</div>
                </td>
                <td className="px-4 py-3 text-right text-xs">
                  {c.credit_limit > 0 ? fmtMoney(c.credit_limit, sym) : 'No Limit'}
                </td>
                <td className="px-4 py-3 text-right font-bold text-[#7A5C12]">
                  {fmtMoney(c.current_balance, sym)}
                </td>
                <td className="px-4 py-3 text-right space-x-2">
                  <button
                    onClick={() => onOpenLedger('customer_ledger', c.id)}
                    className="px-2.5 py-1 rounded border border-[#C9A227]/50 text-xs font-semibold text-[#7A5C12] hover:bg-[#FAF7F0] cursor-pointer"
                  >
                    Ledger
                  </button>
                  {canManage && (
                    <button
                      onClick={() => setEditing({ ...c })}
                      className="px-2.5 py-1 rounded border border-[#0B0B0D]/20 text-xs font-semibold cursor-pointer"
                    >
                      Edit
                    </button>
                  )}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>

      {editing && (
        <div className="fixed inset-0 z-50 bg-black/60 flex items-center justify-center p-4">
          <form
            onSubmit={save}
            className="bg-white rounded-xl border-2 border-[#C9A227] max-w-lg w-full p-6 space-y-3"
          >
            <h2 className="font-royal text-xl font-bold">
              {editing.id ? 'Edit Customer' : 'New Customer / Retailer'}
            </h2>
            <div className="grid sm:grid-cols-2 gap-3 text-sm">
              <Field label="Customer Name *">
                <input
                  required
                  value={editing.name}
                  onChange={(e) => setEditing({ ...editing, name: e.target.value })}
                  className="w-full px-3 py-2 rounded-lg border border-[#C9A227]/50"
                />
              </Field>
              <Field label="Shop / Business Name">
                <input
                  value={editing.business_name}
                  onChange={(e) => setEditing({ ...editing, business_name: e.target.value })}
                  className="w-full px-3 py-2 rounded-lg border border-[#C9A227]/50"
                />
              </Field>
              <Field label="Customer Type">
                <select
                  value={editing.customer_type}
                  onChange={(e) => setEditing({ ...editing, customer_type: e.target.value })}
                  className="w-full px-3 py-2 rounded-lg border border-[#C9A227]/50"
                >
                  <option value="retailer">Retailer (Wholesale)</option>
                  <option value="walk_in">Walk-in (Retail)</option>
                </select>
              </Field>
              <Field label="Phone">
                <input
                  value={editing.phone}
                  onChange={(e) => setEditing({ ...editing, phone: e.target.value })}
                  className="w-full px-3 py-2 rounded-lg border border-[#C9A227]/50"
                />
              </Field>
              <Field label="City">
                <input
                  value={editing.city}
                  onChange={(e) => setEditing({ ...editing, city: e.target.value })}
                  className="w-full px-3 py-2 rounded-lg border border-[#C9A227]/50"
                />
              </Field>
              <Field label="Credit Limit (0 = unlimited)">
                <input
                  type="number"
                  value={editing.credit_limit}
                  onChange={(e) => setEditing({ ...editing, credit_limit: Number(e.target.value) })}
                  className="w-full px-3 py-2 rounded-lg border border-[#C9A227]/50"
                />
              </Field>
              <div className="sm:col-span-2">
                <Field label="Address">
                  <input
                    value={editing.address}
                    onChange={(e) => setEditing({ ...editing, address: e.target.value })}
                    className="w-full px-3 py-2 rounded-lg border border-[#C9A227]/50"
                  />
                </Field>
              </div>
              {!editing.id && (
                <Field label="Opening Receivable Balance">
                  <input
                    type="number"
                    step="0.01"
                    value={editing.opening_balance}
                    onChange={(e) =>
                      setEditing({ ...editing, opening_balance: Number(e.target.value) })
                    }
                    className="w-full px-3 py-2 rounded-lg border border-[#C9A227]/50"
                  />
                </Field>
              )}
            </div>
            <div className="flex justify-end gap-2 pt-3">
              <button
                type="button"
                onClick={() => setEditing(null)}
                className="px-4 py-2 rounded-lg border border-[#C9A227]/50 text-sm cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="submit"
                className="px-5 py-2 rounded-lg bg-[#0B0B0D] text-[#E8CC6E] border border-[#C9A227] text-sm font-semibold cursor-pointer"
              >
                Save Customer
              </button>
            </div>
          </form>
        </div>
      )}
    </div>
  );
}

export function CustomerPricingPage({ user, settings }) {
  const [prices, setPrices] = useState([]);
  const [customers, setCustomers] = useState([]);
  const [products, setProducts] = useState([]);
  const [form, setForm] = useState({
    customerId: '',
    productId: '',
    negotiatedPrice: 0,
    notes: '',
  });
  const canManage = hasPerm(user, 'manage_customer_pricing');
  const canCosts = hasPerm(user, 'view_costs');
  const sym = settings?.currency_symbol || 'Rs.';

  const load = async () => {
    const [cp, custs, prods] = await Promise.all([
      apiFetch('/customer-prices'),
      apiFetch('/customers'),
      apiFetch('/products'),
    ]);
    setPrices(cp);
    const retailers = custs.filter((c) => c.customer_type === 'retailer');
    setCustomers(retailers.length ? retailers : custs);
    setProducts(prods);
    if (!form.customerId && (retailers[0] || custs[0])) {
      const cid = (retailers[0] || custs[0]).id;
      const pid = prods[0]?.id || '';
      setForm({
        customerId: cid,
        productId: pid,
        negotiatedPrice: prods[0]?.wholesale_price || 0,
        notes: '',
      });
    }
  };
  useEffect(() => {
    load();
  }, []);

  const save = async (e) => {
    e.preventDefault();
    await apiFetch('/customer-prices', { method: 'POST', body: form });
    load();
  };

  const remove = async (id) => {
    await apiFetch(`/customer-prices/${id}`, { method: 'DELETE' });
    load();
  };

  return (
    <div>
      <ModuleBanner
        title="Customer-Wise Negotiated Pricing"
        subtitle="Agreed retailer rates automatically apply in POS billing & wholesale invoices"
      />
      <div className="grid lg:grid-cols-12 gap-6">
        {canManage && (
          <form onSubmit={save} className="lg:col-span-4 ufc-card p-5 space-y-3 h-fit">
            <h2 className="font-royal text-lg font-bold flex items-center gap-2">
              <Tag className="w-4 h-4 text-[#9A7414]" /> Set Agreed Rate
            </h2>
            <Field label="Retailer / Customer *">
              <select
                value={form.customerId}
                onChange={(e) => setForm({ ...form, customerId: Number(e.target.value) })}
                className="w-full px-3 py-2 rounded-lg border border-[#C9A227]/50 text-sm"
              >
                {customers.map((c) => (
                  <option key={c.id} value={c.id}>
                    {c.name} {c.business_name ? `(${c.business_name})` : ''}
                  </option>
                ))}
              </select>
            </Field>
            <Field label="Product *">
              <select
                value={form.productId}
                onChange={(e) => {
                  const pid = Number(e.target.value);
                  const prod = products.find((p) => p.id === pid);
                  setForm({
                    ...form,
                    productId: pid,
                    negotiatedPrice: prod?.wholesale_price || 0,
                  });
                }}
                className="w-full px-3 py-2 rounded-lg border border-[#C9A227]/50 text-sm"
              >
                {products.map((p) => (
                  <option key={p.id} value={p.id}>
                    {p.name} (Whl: {fmtMoney(p.wholesale_price, sym)})
                  </option>
                ))}
              </select>
            </Field>
            <Field label="Negotiated Price *">
              <input
                type="number"
                step="0.01"
                required
                value={form.negotiatedPrice}
                onChange={(e) => setForm({ ...form, negotiatedPrice: Number(e.target.value) })}
                className="w-full px-3 py-2 rounded-lg border border-[#C9A227]/50 text-sm font-bold"
              />
            </Field>
            <Field label="Agreement Notes">
              <input
                value={form.notes}
                onChange={(e) => setForm({ ...form, notes: e.target.value })}
                placeholder="e.g., Seasonal container deal"
                className="w-full px-3 py-2 rounded-lg border border-[#C9A227]/50 text-sm"
              />
            </Field>
            <button
              type="submit"
              className="w-full py-2 rounded-lg bg-[#0B0B0D] text-[#E8CC6E] border border-[#C9A227] font-semibold text-sm cursor-pointer"
            >
              Save Retailer Price
            </button>
          </form>
        )}

        <div className={`${canManage ? 'lg:col-span-8' : 'lg:col-span-12'} ufc-card overflow-hidden`}>
          <table className="w-full text-sm">
            <thead className="bg-[#0B0B0D] text-[#E8CC6E] text-xs uppercase">
              <tr>
                <th className="px-4 py-3 text-left">Retailer</th>
                <th className="px-4 py-3 text-left">Product</th>
                {canCosts && <th className="px-4 py-3 text-right">Landed Cost</th>}
                <th className="px-4 py-3 text-right">Std. Wholesale</th>
                <th className="px-4 py-3 text-right">Agreed Rate</th>
                {canManage && <th className="px-4 py-3 text-right">Remove</th>}
              </tr>
            </thead>
            <tbody>
              {prices.map((cp) => (
                <tr key={cp.id} className="border-b border-[#F4EDE0]">
                  <td className="px-4 py-3">
                    <div className="font-semibold">{cp.customer_name}</div>
                    <div className="text-xs text-[#5A5344]">{cp.business_name}</div>
                  </td>
                  <td className="px-4 py-3">
                    <div className="font-medium">{cp.product_name}</div>
                    <div className="text-xs text-[#5A5344]">{cp.notes}</div>
                  </td>
                  {canCosts && (
                    <td className="px-4 py-3 text-right text-xs text-[#5A5344]">
                      {fmtMoney(cp.landed_cost, sym)}
                    </td>
                  )}
                  <td className="px-4 py-3 text-right text-[#5A5344]">
                    {fmtMoney(cp.wholesale_price, sym)}
                  </td>
                  <td className="px-4 py-3 text-right font-bold text-[#7A5C12]">
                    {fmtMoney(cp.negotiated_price, sym)}
                  </td>
                  {canManage && (
                    <td className="px-4 py-3 text-right">
                      <button
                        onClick={() => remove(cp.id)}
                        className="text-[#8B2635] hover:opacity-75 cursor-pointer"
                      >
                        <Trash2 className="w-4 h-4" />
                      </button>
                    </td>
                  )}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>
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
