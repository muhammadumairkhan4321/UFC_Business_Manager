import React, { useEffect, useState } from 'react';
import {
  Barcode,
  Crown,
  Eye,
  FileText,
  Plus,
  Printer,
  RotateCcw,
  Search,
  ShoppingBag,
  Trash2,
} from 'lucide-react';
import { apiFetch, fmtMoney, hasPerm, openAuthorizedPdf } from '../api.js';
import { ModuleBanner, StatusBadge } from '../components/RoyalOrnament.jsx';

export function PosBillingPage({ user, settings, onInvoiceCreated }) {
  const [customers, setCustomers] = useState([]);
  const [products, setProducts] = useState([]);
  const [customerId, setCustomerId] = useState('');
  const [saleMode, setSaleMode] = useState('retail');
  const [barcodeInput, setBarcodeInput] = useState('');
  const [productSearch, setProductSearch] = useState('');
  const [cart, setCart] = useState([]);
  const [discountAmount, setDiscountAmount] = useState(0);
  const [taxAmount, setTaxAmount] = useState(0);
  const [deliveryCharges, setDeliveryCharges] = useState(0);
  const [paidAmount, setPaidAmount] = useState(0);
  const [paymentMethod, setPaymentMethod] = useState('cash');
  const [notes, setNotes] = useState('');
  const [lastInvoice, setLastInvoice] = useState(null);
  const [error, setError] = useState('');

  const sym = settings?.currency_symbol || 'Rs.';

  const load = async () => {
    const [custs, prods] = await Promise.all([
      apiFetch('/customers'),
      apiFetch('/products?onlyActive=1'),
    ]);
    setCustomers(custs);
    setProducts(prods);
    if (custs.length && !customerId) {
      setCustomerId(String(custs[0].id));
      setSaleMode(custs[0].customer_type === 'retailer' ? 'wholesale' : 'retail');
    }
  };
  useEffect(() => {
    load();
  }, []);

  // Re-resolve prices whenever customer or saleMode changes
  useEffect(() => {
    if (!cart.length) return;
    Promise.all(
      cart.map(async (item) => {
        const res = await apiFetch(
          `/customer-prices/resolve?customerId=${customerId || ''}&productId=${item.product.id}&saleMode=${saleMode}`
        );
        return {
          ...item,
          unit_price: res.unitPrice,
          price_source: res.priceSource,
        };
      })
    ).then(setCart);
  }, [customerId, saleMode]);

  const addProductToCart = async (prod) => {
    setError('');
    if (prod.saleable_stock <= 0) {
      setError(`"${prod.name}" has 0 saleable stock (damaged stock cannot be sold).`);
      return;
    }
    const existingIdx = cart.findIndex((c) => c.product.id === prod.id);
    if (existingIdx >= 0) {
      const next = [...cart];
      if (next[existingIdx].quantity + 1 > prod.saleable_stock) {
        setError(`Only ${prod.saleable_stock} saleable units available for "${prod.name}".`);
        return;
      }
      next[existingIdx].quantity += 1;
      setCart(next);
      return;
    }

    const res = await apiFetch(
      `/customer-prices/resolve?customerId=${customerId || ''}&productId=${prod.id}&saleMode=${saleMode}`
    );
    setCart([
      ...cart,
      {
        product: prod,
        quantity: 1,
        unit_price: res.unitPrice,
        price_source: res.priceSource,
        save_negotiated_price: false,
      },
    ]);
  };

  const handleBarcodeScan = async (e) => {
    e.preventDefault();
    if (!barcodeInput.trim()) return;
    try {
      const prod = await apiFetch(`/products/barcode/${encodeURIComponent(barcodeInput.trim())}`);
      await addProductToCart(prod);
      setBarcodeInput('');
    } catch (err) {
      setError(err.message);
    }
  };

  const subtotal = cart.reduce((s, c) => s + Number(c.quantity) * Number(c.unit_price), 0);
  const grandTotal = Math.max(
    0,
    subtotal - Number(discountAmount || 0) + Number(taxAmount || 0) + Number(deliveryCharges || 0)
  );
  const balanceDue = Math.max(0, grandTotal - Number(paidAmount || 0));

  const selectedCustomer = customers.find((c) => String(c.id) === String(customerId));

  const submitSale = async (e) => {
    e.preventDefault();
    setError('');
    if (!cart.length) {
      setError('Add at least one crockery item to the bill.');
      return;
    }
    try {
      const inv = await apiFetch('/invoices', {
        method: 'POST',
        body: {
          customerId: customerId ? Number(customerId) : null,
          saleMode,
          items: cart.map((c) => ({
            product_id: c.product.id,
            quantity: Number(c.quantity),
            unit_price: Number(c.unit_price),
            save_negotiated_price: Boolean(c.save_negotiated_price),
          })),
          discountAmount: Number(discountAmount || 0),
          taxAmount: Number(taxAmount || 0),
          deliveryCharges: Number(deliveryCharges || 0),
          paidAmount: Number(paidAmount || 0),
          paymentMethod,
          notes,
        },
      });
      setLastInvoice(inv);
      setCart([]);
      setDiscountAmount(0);
      setTaxAmount(0);
      setDeliveryCharges(0);
      setPaidAmount(0);
      setNotes('');
      load();
      if (onInvoiceCreated) onInvoiceCreated(inv);
    } catch (err) {
      setError(err.message);
    }
  };

  const filteredProducts = products.filter((p) => {
    if (!productSearch.trim()) return true;
    const q = productSearch.toLowerCase();
    return (
      p.name.toLowerCase().includes(q) ||
      p.sku.toLowerCase().includes(q) ||
      p.barcode.toLowerCase().includes(q)
    );
  });

  return (
    <div>
      <ModuleBanner
        title="Sales & POS Billing"
        subtitle="Fast barcode checkout, automatic retailer negotiated pricing & installment credit"
      />

      {error && (
        <div className="mb-4 p-3 rounded-lg bg-[#8B2635]/10 border border-[#8B2635]/40 text-sm text-[#8B2635] font-medium">
          {error}
        </div>
      )}

      {lastInvoice && (
        <div className="mb-5 p-4 rounded-xl bg-[#0B0B0D] text-white border border-[#C9A227] flex flex-wrap items-center justify-between gap-3">
          <div>
            <div className="text-xs uppercase tracking-wider text-[#E8CC6E]">
              Invoice Completed Successfully
            </div>
            <div className="font-royal text-lg font-bold">
              {lastInvoice.invoice_number} — {lastInvoice.customer_name_snapshot} •{' '}
              {fmtMoney(lastInvoice.grand_total, sym)}
            </div>
            <div className="text-xs text-[#FAF7F0]/75">
              Paid: {fmtMoney(lastInvoice.paid_amount, sym)} | Balance Due:{' '}
              {fmtMoney(lastInvoice.balance_due, sym)}
            </div>
          </div>
          <div className="flex gap-2">
            <button
              onClick={() => openAuthorizedPdf(`/invoices/${lastInvoice.id}/pdf`)}
              className="px-4 py-2 rounded-lg bg-[#C9A227] text-[#0B0B0D] font-semibold text-sm inline-flex items-center gap-2 cursor-pointer"
            >
              <Printer className="w-4 h-4" /> Print / PDF Invoice
            </button>
          </div>
        </div>
      )}

      <div className="grid lg:grid-cols-12 gap-6">
        {/* Left: Barcode Scan & Product Picker */}
        <div className="lg:col-span-6 space-y-4">
          <div className="ufc-card p-4 space-y-3">
            <form onSubmit={handleBarcodeScan} className="flex gap-2">
              <div className="relative flex-1">
                <Barcode className="w-4 h-4 text-[#9A7414] absolute left-3 top-2.5" />
                <input
                  value={barcodeInput}
                  onChange={(e) => setBarcodeInput(e.target.value)}
                  placeholder="Scan barcode or type SKU + Enter..."
                  className="w-full pl-9 pr-3 py-2 rounded-lg border border-[#C9A227]/60 bg-[#FAF7F0] text-sm font-mono"
                />
              </div>
              <button
                type="submit"
                className="px-4 py-2 rounded-lg bg-[#0B0B0D] text-[#E8CC6E] border border-[#C9A227] text-sm font-semibold cursor-pointer"
              >
                Scan
              </button>
            </form>

            <div className="relative">
              <Search className="w-4 h-4 text-[#9A7414] absolute left-3 top-2.5" />
              <input
                value={productSearch}
                onChange={(e) => setProductSearch(e.target.value)}
                placeholder="Filter crockery catalog..."
                className="w-full pl-9 pr-3 py-2 rounded-lg border border-[#C9A227]/35 text-sm"
              />
            </div>

            <div className="grid sm:grid-cols-2 gap-2.5 max-h-[520px] overflow-y-auto pr-1">
              {filteredProducts.map((p) => (
                <button
                  key={p.id}
                  type="button"
                  onClick={() => addProductToCart(p)}
                  disabled={p.saleable_stock <= 0}
                  className="text-left p-3 rounded-lg border border-[#C9A227]/35 bg-[#FAF7F0] hover:border-[#C9A227] hover:bg-white transition cursor-pointer disabled:opacity-50"
                >
                  <div className="flex justify-between items-start gap-2">
                    <span className="font-semibold text-sm text-[#0B0B0D] line-clamp-2">
                      {p.name}
                    </span>
                    <span className="text-[11px] font-bold px-1.5 py-0.5 rounded bg-[#0B0B0D] text-[#E8CC6E] shrink-0">
                      {p.saleable_stock} left
                    </span>
                  </div>
                  <div className="text-[11px] text-[#5A5344] mt-1">
                    {p.sku} • {p.category_name}
                  </div>
                  <div className="flex justify-between items-center mt-2 pt-1.5 border-t border-[#C9A227]/20 text-xs">
                    <span className="text-[#7A5C12]">
                      Whl: <strong>{fmtMoney(p.wholesale_price, sym)}</strong>
                    </span>
                    <span className="text-[#0B0B0D]">
                      Ret: <strong>{fmtMoney(p.retail_price, sym)}</strong>
                    </span>
                  </div>
                </button>
              ))}
            </div>
          </div>
        </div>

        {/* Right: Invoice Cart & Checkout */}
        <form onSubmit={submitSale} className="lg:col-span-6 ufc-card p-5 space-y-4 h-fit">
          <div className="grid sm:grid-cols-2 gap-3 text-sm">
            <div>
              <label className="block text-xs font-semibold uppercase text-[#5A5344] mb-1">
                Customer / Retailer
              </label>
              <select
                value={customerId}
                onChange={(e) => {
                  const cid = e.target.value;
                  setCustomerId(cid);
                  const c = customers.find((x) => String(x.id) === cid);
                  if (c) setSaleMode(c.customer_type === 'retailer' ? 'wholesale' : 'retail');
                }}
                className="w-full px-3 py-2 rounded-lg border border-[#C9A227]/50 bg-[#FAF7F0]"
              >
                {customers.map((c) => (
                  <option key={c.id} value={c.id}>
                    {c.name} {c.business_name ? `(${c.business_name})` : ''} — Bal:{' '}
                    {fmtMoney(c.current_balance, sym)}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label className="block text-xs font-semibold uppercase text-[#5A5344] mb-1">
                Pricing Mode
              </label>
              <select
                value={saleMode}
                onChange={(e) => setSaleMode(e.target.value)}
                className="w-full px-3 py-2 rounded-lg border border-[#C9A227]/50 bg-[#FAF7F0]"
              >
                <option value="retail">Retail Counter</option>
                <option value="wholesale">Wholesale / Retailer</option>
              </select>
            </div>
          </div>

          <div className="border border-[#C9A227]/35 rounded-lg overflow-hidden">
            <table className="w-full text-sm">
              <thead className="bg-[#0B0B0D] text-[#E8CC6E] text-xs uppercase">
                <tr>
                  <th className="p-2.5 text-left">Item</th>
                  <th className="p-2.5 text-center w-20">Qty</th>
                  <th className="p-2.5 text-right w-28">Unit Price</th>
                  <th className="p-2.5 text-right">Total</th>
                  <th className="p-2.5 w-8" />
                </tr>
              </thead>
              <tbody>
                {cart.length === 0 ? (
                  <tr>
                    <td colSpan={5} className="p-6 text-center text-[#5A5344]">
                      <ShoppingBag className="w-6 h-6 mx-auto mb-1 text-[#C9A227]" />
                      Select or scan crockery items to build invoice
                    </td>
                  </tr>
                ) : (
                  cart.map((item, idx) => (
                    <tr key={item.product.id} className="border-b border-[#F4EDE0]">
                      <td className="p-2.5">
                        <div className="font-semibold text-[#0B0B0D] text-xs">
                          {item.product.name}
                        </div>
                        <div className="flex flex-wrap items-center gap-2 mt-1">
                          <span className="text-[10px] px-1.5 py-0.5 rounded bg-[#FAF7F0] border border-[#C9A227]/40 text-[#7A5C12] uppercase">
                            {item.price_source.replace(/_/g, ' ')}
                          </span>
                          {selectedCustomer?.customer_type === 'retailer' && (
                            <label className="inline-flex items-center gap-1 text-[10px] text-[#5A5344] cursor-pointer">
                              <input
                                type="checkbox"
                                checked={item.save_negotiated_price}
                                onChange={(e) => {
                                  const next = [...cart];
                                  next[idx].save_negotiated_price = e.target.checked;
                                  setCart(next);
                                }}
                              />
                              Save Agreed Rate
                            </label>
                          )}
                        </div>
                      </td>
                      <td className="p-2.5">
                        <input
                          type="number"
                          min="1"
                          max={item.product.saleable_stock}
                          value={item.quantity}
                          onChange={(e) => {
                            const next = [...cart];
                            next[idx].quantity = Math.max(1, Number(e.target.value));
                            setCart(next);
                          }}
                          className="w-16 px-2 py-1 rounded border border-[#C9A227]/40 text-center"
                        />
                      </td>
                      <td className="p-2.5">
                        <input
                          type="number"
                          step="0.01"
                          value={item.unit_price}
                          onChange={(e) => {
                            const next = [...cart];
                            next[idx].unit_price = Number(e.target.value);
                            next[idx].price_source = 'manual_override';
                            setCart(next);
                          }}
                          className="w-24 px-2 py-1 rounded border border-[#C9A227]/40 text-right font-semibold"
                        />
                      </td>
                      <td className="p-2.5 text-right font-bold">
                        {fmtMoney(item.quantity * item.unit_price, sym)}
                      </td>
                      <td className="p-2.5 text-right">
                        <button
                          type="button"
                          onClick={() => setCart(cart.filter((_, i) => i !== idx))}
                          className="text-[#8B2635] cursor-pointer"
                        >
                          <Trash2 className="w-4 h-4" />
                        </button>
                      </td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>

          <div className="grid grid-cols-3 gap-2.5 text-xs">
            <div>
              <label className="font-semibold text-[#5A5344]">Discount</label>
              <input
                type="number"
                step="0.01"
                value={discountAmount}
                onChange={(e) => setDiscountAmount(e.target.value)}
                className="w-full mt-1 px-2.5 py-1.5 rounded border border-[#C9A227]/40"
              />
            </div>
            <div>
              <label className="font-semibold text-[#5A5344]">Tax</label>
              <input
                type="number"
                step="0.01"
                value={taxAmount}
                onChange={(e) => setTaxAmount(e.target.value)}
                className="w-full mt-1 px-2.5 py-1.5 rounded border border-[#C9A227]/40"
              />
            </div>
            <div>
              <label className="font-semibold text-[#5A5344]">Delivery</label>
              <input
                type="number"
                step="0.01"
                value={deliveryCharges}
                onChange={(e) => setDeliveryCharges(e.target.value)}
                className="w-full mt-1 px-2.5 py-1.5 rounded border border-[#C9A227]/40"
              />
            </div>
          </div>

          <div className="p-4 rounded-xl bg-[#FAF7F0] border border-[#C9A227]/50 space-y-3">
            <div className="flex justify-between items-center">
              <span className="text-sm font-semibold text-[#5A5344]">Grand Total</span>
              <span className="font-royal text-2xl font-bold text-[#0B0B0D]">
                {fmtMoney(grandTotal, sym)}
              </span>
            </div>
            <div className="grid sm:grid-cols-2 gap-3 text-sm">
              <div>
                <div className="flex justify-between items-center mb-1">
                  <label className="text-xs font-semibold text-[#5A5344]">
                    Paid Now (Partial / Full)
                  </label>
                  <button
                    type="button"
                    onClick={() => setPaidAmount(grandTotal)}
                    className="text-[11px] font-bold text-[#7A5C12] underline cursor-pointer"
                  >
                    Full Pay
                  </button>
                </div>
                <input
                  type="number"
                  step="0.01"
                  value={paidAmount}
                  onChange={(e) => setPaidAmount(e.target.value)}
                  className="w-full px-3 py-2 rounded-lg border border-[#C9A227]/50 bg-white font-bold"
                />
              </div>
              <div>
                <label className="block text-xs font-semibold text-[#5A5344] mb-1">
                  Payment Method
                </label>
                <select
                  value={paymentMethod}
                  onChange={(e) => setPaymentMethod(e.target.value)}
                  className="w-full px-3 py-2 rounded-lg border border-[#C9A227]/50 bg-white"
                >
                  <option value="cash">Cash</option>
                  <option value="bank_transfer">Bank Transfer</option>
                  <option value="cheque">Cheque</option>
                  <option value="jazzcash_easypaisa">JazzCash / EasyPaisa</option>
                </select>
              </div>
            </div>
            <div className="flex justify-between text-xs font-semibold pt-1">
              <span className="text-[#5A5344]">Remaining Balance (Added to Ledger):</span>
              <span className={balanceDue > 0 ? 'text-[#8B2635]' : 'text-[#7A5C12]'}>
                {fmtMoney(balanceDue, sym)}
              </span>
            </div>
          </div>

          <button
            type="submit"
            className="w-full py-3 rounded-lg bg-[#0B0B0D] hover:bg-[#1C1C22] text-[#E8CC6E] border border-[#C9A227] font-bold text-sm tracking-wide shadow cursor-pointer"
          >
            Complete Sale &amp; Generate Invoice
          </button>
        </form>
      </div>
    </div>
  );
}

export function InvoicesPage({ user, settings }) {
  const [invoices, setInvoices] = useState([]);
  const [search, setSearch] = useState('');
  const [statusFilter, setStatusFilter] = useState('');
  const [detail, setDetail] = useState(null);
  const canProfit = hasPerm(user, 'view_profit');
  const canCosts = hasPerm(user, 'view_costs');
  const sym = settings?.currency_symbol || 'Rs.';

  const load = () =>
    apiFetch(
      `/invoices?search=${encodeURIComponent(search)}&paymentStatus=${encodeURIComponent(statusFilter)}`
    ).then(setInvoices);

  useEffect(() => {
    load();
  }, [search, statusFilter]);

  const openDetail = async (id) => {
    const inv = await apiFetch(`/invoices/${id}`);
    setDetail(inv);
  };

  return (
    <div>
      <ModuleBanner
        title="Invoice Management & Archive"
        subtitle="Immutable historical invoices, installment payment statuses & PDF printing"
      />

      <div className="ufc-card p-4 mb-5 flex flex-wrap gap-3">
        <div className="relative flex-1 min-w-[220px]">
          <Search className="w-4 h-4 text-[#9A7414] absolute left-3 top-2.5" />
          <input
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Search invoice # or customer name..."
            className="w-full pl-9 pr-3 py-2 rounded-lg border border-[#C9A227]/40 bg-[#FAF7F0] text-sm"
          />
        </div>
        <select
          value={statusFilter}
          onChange={(e) => setStatusFilter(e.target.value)}
          className="px-3 py-2 rounded-lg border border-[#C9A227]/40 bg-[#FAF7F0] text-sm"
        >
          <option value="">All Payment Statuses</option>
          <option value="paid">Paid</option>
          <option value="partial">Partial</option>
          <option value="unpaid">Unpaid</option>
        </select>
      </div>

      <div className="ufc-card overflow-hidden">
        <table className="w-full text-sm">
          <thead className="bg-[#0B0B0D] text-[#E8CC6E] text-xs uppercase">
            <tr>
              <th className="px-4 py-3 text-left">Invoice #</th>
              <th className="px-4 py-3 text-left">Date</th>
              <th className="px-4 py-3 text-left">Customer</th>
              <th className="px-4 py-3 text-right">Grand Total</th>
              <th className="px-4 py-3 text-right">Paid</th>
              <th className="px-4 py-3 text-right">Balance Due</th>
              {canProfit && <th className="px-4 py-3 text-right">Hist. Profit</th>}
              <th className="px-4 py-3 text-left">Status</th>
              <th className="px-4 py-3 text-right">Actions</th>
            </tr>
          </thead>
          <tbody>
            {invoices.map((inv) => (
              <tr key={inv.id} className="border-b border-[#F4EDE0]">
                <td className="px-4 py-3 font-semibold">{inv.invoice_number}</td>
                <td className="px-4 py-3 text-xs">{inv.invoice_date}</td>
                <td className="px-4 py-3">{inv.customer_name_snapshot}</td>
                <td className="px-4 py-3 text-right font-bold">{fmtMoney(inv.grand_total, sym)}</td>
                <td className="px-4 py-3 text-right">{fmtMoney(inv.paid_amount, sym)}</td>
                <td className="px-4 py-3 text-right font-semibold text-[#8B2635]">
                  {fmtMoney(inv.balance_due, sym)}
                </td>
                {canProfit && (
                  <td className="px-4 py-3 text-right font-bold text-[#7A5C12]">
                    {fmtMoney(inv.total_profit_snapshot, sym)}
                  </td>
                )}
                <td className="px-4 py-3">
                  <StatusBadge status={inv.payment_status} />
                </td>
                <td className="px-4 py-3 text-right space-x-1.5">
                  <button
                    onClick={() => openDetail(inv.id)}
                    className="p-1.5 rounded border border-[#C9A227]/40 hover:bg-[#FAF7F0] cursor-pointer"
                    title="View Details"
                  >
                    <Eye className="w-4 h-4 text-[#7A5C12]" />
                  </button>
                  <button
                    onClick={() => openAuthorizedPdf(`/invoices/${inv.id}/pdf`)}
                    className="p-1.5 rounded border border-[#C9A227]/40 hover:bg-[#FAF7F0] cursor-pointer"
                    title="Open PDF Invoice"
                  >
                    <FileText className="w-4 h-4 text-[#0B0B0D]" />
                  </button>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>

      {detail && (
        <div className="fixed inset-0 z-50 bg-black/60 flex items-center justify-center p-4">
          <div className="bg-white rounded-xl border-2 border-[#C9A227] max-w-3xl w-full p-6 space-y-4 max-h-[90vh] overflow-y-auto">
            <div className="flex justify-between items-start">
              <div>
                <h3 className="font-royal text-xl font-bold text-[#0B0B0D]">
                  Invoice {detail.invoice_number}
                </h3>
                <p className="text-xs text-[#5A5344]">
                  {detail.customer_name_snapshot} • Date: {detail.invoice_date} • Mode:{' '}
                  {detail.sale_mode}
                </p>
              </div>
              <div className="flex gap-2">
                <button
                  onClick={() => openAuthorizedPdf(`/invoices/${detail.id}/pdf`)}
                  className="px-3 py-1.5 rounded bg-[#0B0B0D] text-[#E8CC6E] text-xs font-semibold inline-flex items-center gap-1.5 cursor-pointer"
                >
                  <Printer className="w-3.5 h-3.5" /> PDF
                </button>
                <button
                  onClick={() => setDetail(null)}
                  className="px-3 py-1.5 rounded border border-[#C9A227]/50 text-xs font-semibold cursor-pointer"
                >
                  Close
                </button>
              </div>
            </div>

            <table className="w-full text-sm">
              <thead className="bg-[#FAF7F0] text-xs uppercase text-[#7A5C12]">
                <tr>
                  <th className="p-2 text-left">Item (Snapshot)</th>
                  <th className="p-2 text-right">Qty</th>
                  <th className="p-2 text-right">Unit Price</th>
                  {canCosts && <th className="p-2 text-right">Cost Snapshot</th>}
                  {canProfit && <th className="p-2 text-right">Profit Snapshot</th>}
                  <th className="p-2 text-right">Line Total</th>
                </tr>
              </thead>
              <tbody>
                {detail.items.map((it) => (
                  <tr key={it.id} className="border-b border-[#F4EDE0]">
                    <td className="p-2">
                      <div className="font-medium">{it.product_name_snapshot}</div>
                      <div className="text-[11px] text-[#5A5344]">
                        {it.sku_snapshot} • {it.price_source.replace(/_/g, ' ')}
                        {it.returned_quantity > 0 ? ` • Returned: ${it.returned_quantity}` : ''}
                      </div>
                    </td>
                    <td className="p-2 text-right">{it.quantity}</td>
                    <td className="p-2 text-right">{fmtMoney(it.unit_price_snapshot, sym)}</td>
                    {canCosts && (
                      <td className="p-2 text-right text-xs text-[#5A5344]">
                        {fmtMoney(it.unit_landed_cost_snapshot, sym)}
                      </td>
                    )}
                    {canProfit && (
                      <td className="p-2 text-right font-semibold text-[#7A5C12]">
                        {fmtMoney(it.line_profit_snapshot, sym)}
                      </td>
                    )}
                    <td className="p-2 text-right font-bold">{fmtMoney(it.line_total, sym)}</td>
                  </tr>
                ))}
              </tbody>
            </table>

            {canProfit && (
              <div className="p-3 rounded-lg bg-[#0B0B0D] text-[#E8CC6E] text-xs flex items-center justify-between">
                <span className="inline-flex items-center gap-1.5 font-semibold">
                  <Crown className="w-3.5 h-3.5" /> Immutable Historical Invoice Profit:
                </span>
                <span className="font-bold text-sm">
                  {fmtMoney(detail.total_profit_snapshot, sym)}
                </span>
              </div>
            )}
          </div>
        </div>
      )}
    </div>
  );
}

export function ReturnsPage({ user, settings }) {
  const [invoices, setInvoices] = useState([]);
  const [returns, setReturns] = useState([]);
  const [selectedInvId, setSelectedInvId] = useState('');
  const [selectedInv, setSelectedInv] = useState(null);
  const [lines, setLines] = useState([]);
  const [settlementMode, setSettlementMode] = useState('account_credit');
  const [notes, setNotes] = useState('');

  const canManage = hasPerm(user, 'manage_returns');
  const sym = settings?.currency_symbol || 'Rs.';

  const load = async () => {
    const [invs, rets] = await Promise.all([apiFetch('/invoices'), apiFetch('/returns')]);
    setInvoices(invs);
    setReturns(rets);
  };
  useEffect(() => {
    load();
  }, []);

  const pickInvoice = async (id) => {
    setSelectedInvId(id);
    if (!id) {
      setSelectedInv(null);
      setLines([]);
      return;
    }
    const inv = await apiFetch(`/invoices/${id}`);
    setSelectedInv(inv);
    setLines(
      inv.items.map((it) => ({
        invoice_item_id: it.id,
        name: it.product_name_snapshot,
        soldQty: it.quantity,
        returnedQty: it.returned_quantity || 0,
        quantity: 0,
        condition: 'saleable',
      }))
    );
  };

  const submitReturn = async (e) => {
    e.preventDefault();
    const activeLines = lines.filter((l) => Number(l.quantity) > 0);
    if (!activeLines.length) {
      alert('Enter at least one return quantity.');
      return;
    }
    try {
      await apiFetch('/returns', {
        method: 'POST',
        body: {
          invoiceId: Number(selectedInvId),
          settlementMode,
          notes,
          items: activeLines.map((l) => ({
            invoice_item_id: l.invoice_item_id,
            quantity: Number(l.quantity),
            condition: l.condition,
          })),
        },
      });
      setSelectedInvId('');
      setSelectedInv(null);
      setLines([]);
      setNotes('');
      load();
    } catch (err) {
      alert(err.message);
    }
  };

  return (
    <div>
      <ModuleBanner
        title="Returns & Exchanges Management"
        subtitle="Route returned crockery to Saleable Stock or Damaged/Broken Stock & credit ledgers"
      />

      {canManage && (
        <form onSubmit={submitReturn} className="ufc-card p-5 mb-6 space-y-4">
          <h2 className="font-royal text-lg font-bold flex items-center gap-2">
            <RotateCcw className="w-4 h-4 text-[#9A7414]" /> Process Customer Return
          </h2>
          <div className="grid sm:grid-cols-3 gap-4 text-sm">
            <div>
              <label className="block text-xs font-semibold text-[#5A5344] mb-1">
                Select Invoice
              </label>
              <select
                value={selectedInvId}
                onChange={(e) => pickInvoice(e.target.value)}
                className="w-full px-3 py-2 rounded-lg border border-[#C9A227]/50 bg-[#FAF7F0]"
              >
                <option value="">-- Choose Invoice --</option>
                {invoices.map((i) => (
                  <option key={i.id} value={i.id}>
                    {i.invoice_number} — {i.customer_name_snapshot} ({fmtMoney(i.grand_total, sym)})
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label className="block text-xs font-semibold text-[#5A5344] mb-1">
                Settlement Mode
              </label>
              <select
                value={settlementMode}
                onChange={(e) => setSettlementMode(e.target.value)}
                className="w-full px-3 py-2 rounded-lg border border-[#C9A227]/50 bg-[#FAF7F0]"
              >
                <option value="account_credit">Credit Customer Account</option>
                <option value="cash_refund">Cash Refund</option>
                <option value="exchange">Exchange Credit</option>
              </select>
            </div>
            <div>
              <label className="block text-xs font-semibold text-[#5A5344] mb-1">Notes</label>
              <input
                value={notes}
                onChange={(e) => setNotes(e.target.value)}
                placeholder="Reason for return..."
                className="w-full px-3 py-2 rounded-lg border border-[#C9A227]/50"
              />
            </div>
          </div>

          {selectedInv && (
            <div className="space-y-3">
              <table className="w-full text-sm">
                <thead className="bg-[#FAF7F0] text-xs uppercase text-[#7A5C12]">
                  <tr>
                    <th className="p-2 text-left">Item</th>
                    <th className="p-2 text-right">Returnable</th>
                    <th className="p-2 text-right w-28">Return Qty</th>
                    <th className="p-2 text-left w-52">Condition Disposition</th>
                  </tr>
                </thead>
                <tbody>
                  {lines.map((l, idx) => {
                    const maxRet = l.soldQty - l.returnedQty;
                    return (
                      <tr key={l.invoice_item_id} className="border-b border-[#F4EDE0]">
                        <td className="p-2 font-medium">{l.name}</td>
                        <td className="p-2 text-right">{maxRet}</td>
                        <td className="p-2">
                          <input
                            type="number"
                            min="0"
                            max={maxRet}
                            value={l.quantity}
                            onChange={(e) => {
                              const next = [...lines];
                              next[idx].quantity = Number(e.target.value);
                              setLines(next);
                            }}
                            className="w-full px-2 py-1 rounded border border-[#C9A227]/40 text-right"
                          />
                        </td>
                        <td className="p-2">
                          <select
                            value={l.condition}
                            onChange={(e) => {
                              const next = [...lines];
                              next[idx].condition = e.target.value;
                              setLines(next);
                            }}
                            className="w-full px-2 py-1 rounded border border-[#C9A227]/40"
                          >
                            <option value="saleable">Good / Resellable Stock</option>
                            <option value="damaged">Damaged / Broken (Non-Saleable)</option>
                          </select>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
              <button
                type="submit"
                className="px-5 py-2 rounded-lg bg-[#0B0B0D] text-[#E8CC6E] border border-[#C9A227] text-sm font-semibold cursor-pointer"
              >
                Confirm Return &amp; Update Stock
              </button>
            </div>
          )}
        </form>
      )}

      <div className="ufc-card overflow-hidden">
        <table className="w-full text-sm">
          <thead className="bg-[#0B0B0D] text-[#E8CC6E] text-xs uppercase">
            <tr>
              <th className="px-4 py-3 text-left">Return #</th>
              <th className="px-4 py-3 text-left">Date</th>
              <th className="px-4 py-3 text-left">Invoice #</th>
              <th className="px-4 py-3 text-left">Customer</th>
              <th className="px-4 py-3 text-left">Settlement</th>
              <th className="px-4 py-3 text-right">Refund Amount</th>
            </tr>
          </thead>
          <tbody>
            {returns.length === 0 ? (
              <tr>
                <td colSpan={6} className="py-8 text-center text-[#5A5344]">
                  No returns recorded.
                </td>
              </tr>
            ) : (
              returns.map((r) => (
                <tr key={r.id} className="border-b border-[#F4EDE0]">
                  <td className="px-4 py-3 font-semibold">{r.return_number}</td>
                  <td className="px-4 py-3 text-xs">{r.return_date}</td>
                  <td className="px-4 py-3">{r.invoice_number}</td>
                  <td className="px-4 py-3">{r.customer_name || 'Walk-in'}</td>
                  <td className="px-4 py-3 text-xs uppercase">
                    {r.settlement_mode.replace(/_/g, ' ')}
                  </td>
                  <td className="px-4 py-3 text-right font-bold text-[#8B2635]">
                    {fmtMoney(r.total_refund_amount, sym)}
                  </td>
                </tr>
              ))
            )}
          </tbody>
        </table>
      </div>
    </div>
  );
}
