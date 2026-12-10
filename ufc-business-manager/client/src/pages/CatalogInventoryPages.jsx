import React, { useEffect, useState } from 'react';
import {
  Barcode,
  Edit3,
  PackagePlus,
  Plus,
  Printer,
  Search,
  ShieldAlert,
  Trash2,
} from 'lucide-react';
import { apiFetch, fmtMoney, hasPerm } from '../api.js';
import { ModuleBanner, StatusBadge } from '../components/RoyalOrnament.jsx';
import { BarcodeSvg } from '../components/BarcodeSvg.jsx';

export function ProductsPage({ user, settings }) {
  const [products, setProducts] = useState([]);
  const [categories, setCategories] = useState([]);
  const [search, setSearch] = useState('');
  const [categoryId, setCategoryId] = useState('');
  const [editing, setEditing] = useState(null);
  const [msg, setMsg] = useState('');

  const canCosts = hasPerm(user, 'view_costs');
  const canEdit = hasPerm(user, 'manage_products');
  const sym = settings?.currency_symbol || 'Rs.';

  const load = async () => {
    const [prods, cats] = await Promise.all([
      apiFetch(`/products?search=${encodeURIComponent(search)}&categoryId=${categoryId}`),
      apiFetch('/categories'),
    ]);
    setProducts(prods);
    setCategories(cats);
  };

  useEffect(() => {
    load();
  }, [search, categoryId]);

  const openNew = async () => {
    const { barcode } = await apiFetch('/products/next-barcode');
    setEditing({
      sku: `UFC-${String(Date.now()).slice(-5)}`,
      barcode,
      name: '',
      category_id: categories[0]?.id || 1,
      brand: '',
      unit: 'Set',
      pieces_per_unit: 1,
      is_fragile: true,
      description: '',
      purchase_cost: 0,
      landed_cost: 0,
      wholesale_price: 0,
      retail_price: 0,
      saleable_stock: 0,
      damaged_stock: 0,
      min_stock_alert: 5,
      website_sync_enabled: true,
    });
  };

  const handleSave = async (e) => {
    e.preventDefault();
    try {
      if (editing.id) {
        await apiFetch(`/products/${editing.id}`, { method: 'PUT', body: editing });
        setMsg('Product updated cleanly (historical invoices remain untouched).');
      } else {
        await apiFetch('/products', { method: 'POST', body: editing });
        setMsg('New crockery product added to catalog.');
      }
      setEditing(null);
      load();
    } catch (err) {
      alert(err.message);
    }
  };

  return (
    <div>
      <ModuleBanner
        title="Product Catalog"
        subtitle="Wholesale & retail crockery catalog with separate saleable and damaged stock"
        actions={
          canEdit && (
            <button
              onClick={openNew}
              className="px-4 py-2 rounded-lg bg-[#C9A227] hover:bg-[#D4AF37] text-[#0B0B0D] font-semibold text-sm inline-flex items-center gap-2 cursor-pointer"
            >
              <Plus className="w-4 h-4" /> Add Product
            </button>
          )
        }
      />

      {msg && (
        <div className="mb-4 px-4 py-2.5 rounded-lg bg-[#FAF7F0] border border-[#C9A227] text-sm text-[#7A5C12]">
          {msg}
        </div>
      )}

      <div className="ufc-card p-4 mb-5 flex flex-wrap gap-3 items-center">
        <div className="relative flex-1 min-w-[220px]">
          <Search className="w-4 h-4 text-[#9A7414] absolute left-3 top-2.5" />
          <input
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Search by product name, SKU, barcode, or brand..."
            className="w-full pl-9 pr-3 py-2 rounded-lg border border-[#C9A227]/40 bg-[#FAF7F0] text-sm"
          />
        </div>
        <select
          value={categoryId}
          onChange={(e) => setCategoryId(e.target.value)}
          className="px-3 py-2 rounded-lg border border-[#C9A227]/40 bg-[#FAF7F0] text-sm"
        >
          <option value="">All Categories</option>
          {categories.map((c) => (
            <option key={c.id} value={c.id}>
              {c.name}
            </option>
          ))}
        </select>
      </div>

      <div className="ufc-card overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full text-sm">
            <thead className="bg-[#0B0B0D] text-[#E8CC6E] text-xs uppercase tracking-wider">
              <tr>
                <th className="px-4 py-3 text-left">SKU / Barcode</th>
                <th className="px-4 py-3 text-left">Product</th>
                <th className="px-4 py-3 text-left">Category</th>
                {canCosts && <th className="px-4 py-3 text-right">Landed Cost</th>}
                <th className="px-4 py-3 text-right">Wholesale</th>
                <th className="px-4 py-3 text-right">Retail</th>
                <th className="px-4 py-3 text-right">Saleable</th>
                <th className="px-4 py-3 text-right">Damaged</th>
                {canEdit && <th className="px-4 py-3 text-right">Action</th>}
              </tr>
            </thead>
            <tbody>
              {products.map((p) => (
                <tr key={p.id} className="border-b border-[#F4EDE0] hover:bg-[#FAF7F0]/70">
                  <td className="px-4 py-3">
                    <div className="font-semibold text-[#0B0B0D]">{p.sku}</div>
                    <div className="text-xs text-[#5A5344] font-mono">{p.barcode}</div>
                  </td>
                  <td className="px-4 py-3">
                    <div className="font-semibold text-[#0B0B0D]">{p.name}</div>
                    <div className="text-xs text-[#5A5344]">
                      {p.brand} • {p.unit} ({p.pieces_per_unit} pcs)
                      {p.is_fragile ? ' • Fragile' : ''}
                    </div>
                  </td>
                  <td className="px-4 py-3 text-[#5A5344]">{p.category_name}</td>
                  {canCosts && (
                    <td className="px-4 py-3 text-right font-medium text-[#7A5C12]">
                      {fmtMoney(p.landed_cost, sym)}
                    </td>
                  )}
                  <td className="px-4 py-3 text-right font-semibold">
                    {fmtMoney(p.wholesale_price, sym)}
                  </td>
                  <td className="px-4 py-3 text-right font-semibold">
                    {fmtMoney(p.retail_price, sym)}
                  </td>
                  <td className="px-4 py-3 text-right">
                    <span
                      className={`px-2 py-0.5 rounded font-bold text-xs ${
                        p.saleable_stock <= p.min_stock_alert
                          ? 'bg-[#8B2635]/10 text-[#8B2635]'
                          : 'bg-[#FAF7F0] text-[#0B0B0D] border border-[#C9A227]/40'
                      }`}
                    >
                      {p.saleable_stock}
                    </span>
                  </td>
                  <td className="px-4 py-3 text-right">
                    {p.damaged_stock > 0 ? (
                      <span className="px-2 py-0.5 rounded bg-[#8B2635]/10 text-[#8B2635] font-bold text-xs">
                        {p.damaged_stock}
                      </span>
                    ) : (
                      <span className="text-xs text-[#5A5344]">0</span>
                    )}
                  </td>
                  {canEdit && (
                    <td className="px-4 py-3 text-right">
                      <button
                        onClick={() => setEditing({ ...p })}
                        className="p-1.5 rounded-lg border border-[#C9A227]/40 hover:bg-[#FAF7F0] text-[#7A5C12] cursor-pointer"
                        title="Edit Product"
                      >
                        <Edit3 className="w-4 h-4" />
                      </button>
                    </td>
                  )}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>

      {editing && (
        <div className="fixed inset-0 z-50 bg-black/60 flex items-center justify-center p-4">
          <form
            onSubmit={handleSave}
            className="bg-white rounded-xl border-2 border-[#C9A227] max-w-2xl w-full p-6 max-h-[90vh] overflow-y-auto space-y-4"
          >
            <h2 className="font-royal text-xl font-bold text-[#0B0B0D]">
              {editing.id ? 'Edit Crockery Product' : 'New Crockery Product'}
            </h2>
            <div className="grid sm:grid-cols-2 gap-3 text-sm">
              <Field label="Product Name *">
                <input
                  required
                  value={editing.name}
                  onChange={(e) => setEditing({ ...editing, name: e.target.value })}
                  className="w-full px-3 py-2 rounded-lg border border-[#C9A227]/50"
                />
              </Field>
              <Field label="Category *">
                <select
                  value={editing.category_id}
                  onChange={(e) => setEditing({ ...editing, category_id: Number(e.target.value) })}
                  className="w-full px-3 py-2 rounded-lg border border-[#C9A227]/50"
                >
                  {categories.map((c) => (
                    <option key={c.id} value={c.id}>
                      {c.name}
                    </option>
                  ))}
                </select>
              </Field>
              <Field label="SKU *">
                <input
                  required
                  value={editing.sku}
                  onChange={(e) => setEditing({ ...editing, sku: e.target.value })}
                  className="w-full px-3 py-2 rounded-lg border border-[#C9A227]/50"
                />
              </Field>
              <Field label="Barcode (EAN-13 / Code128) *">
                <input
                  required
                  value={editing.barcode}
                  onChange={(e) => setEditing({ ...editing, barcode: e.target.value })}
                  className="w-full px-3 py-2 rounded-lg border border-[#C9A227]/50 font-mono"
                />
              </Field>
              <Field label="Brand / Origin">
                <input
                  value={editing.brand}
                  onChange={(e) => setEditing({ ...editing, brand: e.target.value })}
                  className="w-full px-3 py-2 rounded-lg border border-[#C9A227]/50"
                />
              </Field>
              <div className="grid grid-cols-2 gap-2">
                <Field label="Unit">
                  <select
                    value={editing.unit}
                    onChange={(e) => setEditing({ ...editing, unit: e.target.value })}
                    className="w-full px-3 py-2 rounded-lg border border-[#C9A227]/50"
                  >
                    <option>Set</option>
                    <option>Piece</option>
                    <option>Box</option>
                    <option>Dozen</option>
                  </select>
                </Field>
                <Field label="Pieces / Unit">
                  <input
                    type="number"
                    min="1"
                    value={editing.pieces_per_unit}
                    onChange={(e) =>
                      setEditing({ ...editing, pieces_per_unit: Number(e.target.value) })
                    }
                    className="w-full px-3 py-2 rounded-lg border border-[#C9A227]/50"
                  />
                </Field>
              </div>

              {canCosts && (
                <>
                  <Field label="Purchase Cost">
                    <input
                      type="number"
                      step="0.01"
                      value={editing.purchase_cost}
                      onChange={(e) =>
                        setEditing({ ...editing, purchase_cost: Number(e.target.value) })
                      }
                      className="w-full px-3 py-2 rounded-lg border border-[#C9A227]/50"
                    />
                  </Field>
                  <Field label="Landed Cost">
                    <input
                      type="number"
                      step="0.01"
                      value={editing.landed_cost}
                      onChange={(e) =>
                        setEditing({ ...editing, landed_cost: Number(e.target.value) })
                      }
                      className="w-full px-3 py-2 rounded-lg border border-[#C9A227]/50"
                    />
                  </Field>
                </>
              )}

              <Field label="Wholesale Price *">
                <input
                  type="number"
                  step="0.01"
                  required
                  value={editing.wholesale_price}
                  onChange={(e) =>
                    setEditing({ ...editing, wholesale_price: Number(e.target.value) })
                  }
                  className="w-full px-3 py-2 rounded-lg border border-[#C9A227]/50"
                />
              </Field>
              <Field label="Retail Price *">
                <input
                  type="number"
                  step="0.01"
                  required
                  value={editing.retail_price}
                  onChange={(e) =>
                    setEditing({ ...editing, retail_price: Number(e.target.value) })
                  }
                  className="w-full px-3 py-2 rounded-lg border border-[#C9A227]/50"
                />
              </Field>

              {!editing.id && (
                <Field label="Opening Saleable Stock">
                  <input
                    type="number"
                    value={editing.saleable_stock}
                    onChange={(e) =>
                      setEditing({ ...editing, saleable_stock: Number(e.target.value) })
                    }
                    className="w-full px-3 py-2 rounded-lg border border-[#C9A227]/50"
                  />
                </Field>
              )}

              <Field label="Min Stock Alert">
                <input
                  type="number"
                  value={editing.min_stock_alert}
                  onChange={(e) =>
                    setEditing({ ...editing, min_stock_alert: Number(e.target.value) })
                  }
                  className="w-full px-3 py-2 rounded-lg border border-[#C9A227]/50"
                />
              </Field>
            </div>

            <div className="flex flex-wrap gap-6 text-sm pt-1">
              <label className="inline-flex items-center gap-2 cursor-pointer">
                <input
                  type="checkbox"
                  checked={Boolean(editing.is_fragile)}
                  onChange={(e) => setEditing({ ...editing, is_fragile: e.target.checked })}
                />
                Fragile Crockery / Glassware
              </label>
              <label className="inline-flex items-center gap-2 cursor-pointer">
                <input
                  type="checkbox"
                  checked={Boolean(editing.website_sync_enabled)}
                  onChange={(e) =>
                    setEditing({ ...editing, website_sync_enabled: e.target.checked })
                  }
                />
                Eligible for Future Website Sync
              </label>
            </div>

            <div className="flex justify-end gap-3 pt-3 border-t border-[#F4EDE0]">
              <button
                type="button"
                onClick={() => setEditing(null)}
                className="px-4 py-2 rounded-lg border border-[#C9A227]/50 text-sm cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="submit"
                className="px-5 py-2 rounded-lg bg-[#0B0B0D] text-[#E8CC6E] border border-[#C9A227] font-semibold text-sm cursor-pointer"
              >
                Save Product
              </button>
            </div>
          </form>
        </div>
      )}
    </div>
  );
}

export function CategoriesPage({ user }) {
  const [cats, setCats] = useState([]);
  const [name, setName] = useState('');
  const [description, setDescription] = useState('');
  const canEdit = hasPerm(user, 'manage_categories');

  const load = () => apiFetch('/categories').then(setCats);
  useEffect(() => {
    load();
  }, []);

  const addCat = async (e) => {
    e.preventDefault();
    await apiFetch('/categories', { method: 'POST', body: { name, description } });
    setName('');
    setDescription('');
    load();
  };

  return (
    <div>
      <ModuleBanner
        title="Category Management"
        subtitle="Organize crockery, bone china, crystal glassware, flatware & cookware"
      />
      <div className="grid lg:grid-cols-12 gap-6">
        {canEdit && (
          <form onSubmit={addCat} className="lg:col-span-4 ufc-card p-5 space-y-3 h-fit">
            <h2 className="font-royal text-lg font-bold text-[#0B0B0D]">Add Category</h2>
            <Field label="Category Name *">
              <input
                required
                value={name}
                onChange={(e) => setName(e.target.value)}
                className="w-full px-3 py-2 rounded-lg border border-[#C9A227]/50 text-sm"
                placeholder="e.g., Porcelain Tea Sets"
              />
            </Field>
            <Field label="Description">
              <textarea
                value={description}
                onChange={(e) => setDescription(e.target.value)}
                rows={3}
                className="w-full px-3 py-2 rounded-lg border border-[#C9A227]/50 text-sm"
              />
            </Field>
            <button
              type="submit"
              className="w-full py-2 rounded-lg bg-[#0B0B0D] text-[#E8CC6E] border border-[#C9A227] font-semibold text-sm cursor-pointer"
            >
              Create Category
            </button>
          </form>
        )}

        <div className={`${canEdit ? 'lg:col-span-8' : 'lg:col-span-12'} ufc-card overflow-hidden`}>
          <table className="w-full text-sm">
            <thead className="bg-[#0B0B0D] text-[#E8CC6E] text-xs uppercase">
              <tr>
                <th className="px-4 py-3 text-left">Category</th>
                <th className="px-4 py-3 text-left">Description</th>
                <th className="px-4 py-3 text-right">Products</th>
                <th className="px-4 py-3 text-right">Saleable Stock</th>
                <th className="px-4 py-3 text-right">Damaged</th>
              </tr>
            </thead>
            <tbody>
              {cats.map((c) => (
                <tr key={c.id} className="border-b border-[#F4EDE0]">
                  <td className="px-4 py-3 font-semibold text-[#0B0B0D]">{c.name}</td>
                  <td className="px-4 py-3 text-[#5A5344]">{c.description}</td>
                  <td className="px-4 py-3 text-right font-bold">{c.product_count}</td>
                  <td className="px-4 py-3 text-right font-semibold text-[#7A5C12]">
                    {c.total_saleable_stock}
                  </td>
                  <td className="px-4 py-3 text-right text-[#8B2635]">
                    {c.total_damaged_stock}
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

export function BarcodesPage({ settings }) {
  const [products, setProducts] = useState([]);
  const [scanCode, setScanCode] = useState('');
  const [scanned, setScanned] = useState(null);
  const [scanErr, setScanErr] = useState('');
  const sym = settings?.currency_symbol || 'Rs.';

  useEffect(() => {
    apiFetch('/products?onlyActive=1').then(setProducts);
  }, []);

  const lookup = async (e) => {
    e.preventDefault();
    setScanErr('');
    try {
      const p = await apiFetch(`/products/barcode/${encodeURIComponent(scanCode.trim())}`);
      setScanned(p);
    } catch (err) {
      setScanned(null);
      setScanErr(err.message);
    }
  };

  return (
    <div>
      <ModuleBanner
        title="Barcode Management & Labels"
        subtitle="EAN-13 / Code128 barcode generation, scanner verification & printable label sheets"
        actions={
          <button
            onClick={() => window.print()}
            className="no-print px-4 py-2 rounded-lg bg-[#C9A227] text-[#0B0B0D] font-semibold text-sm inline-flex items-center gap-2 cursor-pointer"
          >
            <Printer className="w-4 h-4" /> Print Barcode Labels
          </button>
        }
      />

      <div className="no-print ufc-card p-5 mb-6">
        <form onSubmit={lookup} className="flex flex-wrap gap-3 items-center">
          <div className="relative flex-1 min-w-[240px]">
            <Barcode className="w-4 h-4 text-[#9A7414] absolute left-3 top-2.5" />
            <input
              value={scanCode}
              onChange={(e) => setScanCode(e.target.value)}
              placeholder="Scan or enter barcode / SKU to test lookup (e.g., 8964001000014)..."
              className="w-full pl-9 pr-3 py-2 rounded-lg border border-[#C9A227]/50 bg-[#FAF7F0] text-sm font-mono"
            />
          </div>
          <button
            type="submit"
            className="px-4 py-2 rounded-lg bg-[#0B0B0D] text-[#E8CC6E] border border-[#C9A227] text-sm font-semibold cursor-pointer"
          >
            Verify Barcode
          </button>
        </form>
        {scanErr && <p className="mt-2 text-sm text-[#8B2635]">{scanErr}</p>}
        {scanned && (
          <div className="mt-3 p-3 rounded-lg bg-[#FAF7F0] border border-[#C9A227] flex items-center justify-between">
            <div>
              <div className="font-bold text-[#0B0B0D]">{scanned.name}</div>
              <div className="text-xs text-[#5A5344]">
                SKU: {scanned.sku} • Saleable Stock: {scanned.saleable_stock} • Retail:{' '}
                {fmtMoney(scanned.retail_price, sym)}
              </div>
            </div>
            <BarcodeSvg value={scanned.barcode} height={36} />
          </div>
        )}
      </div>

      <div className="grid sm:grid-cols-2 lg:grid-cols-3 gap-4">
        {products.map((p) => (
          <div
            key={p.id}
            className="ufc-card p-4 flex flex-col items-center text-center bg-white"
          >
            <div className="text-[10px] font-bold uppercase tracking-widest text-[#7A5C12]">
              UMAIR FOREIGN CROCKERY
            </div>
            <div className="font-semibold text-sm text-[#0B0B0D] mt-1 line-clamp-1">{p.name}</div>
            <div className="my-2">
              <BarcodeSvg value={p.barcode} height={44} />
            </div>
            <div className="flex items-center justify-between w-full text-xs text-[#5A5344] pt-2 border-t border-[#F4EDE0]">
              <span>SKU: {p.sku}</span>
              <span className="font-bold text-[#0B0B0D]">{fmtMoney(p.retail_price, sym)}</span>
            </div>
          </div>
        ))}
      </div>
    </div>
  );
}

export function InventoryPage({ user, settings }) {
  const [products, setProducts] = useState([]);
  const [movements, setMovements] = useState([]);
  const [adjusting, setAdjusting] = useState(null);
  const canEdit = hasPerm(user, 'manage_inventory');
  const canCosts = hasPerm(user, 'view_costs');
  const sym = settings?.currency_symbol || 'Rs.';

  const load = async () => {
    const [p, m] = await Promise.all([apiFetch('/products'), apiFetch('/stock-movements')]);
    setProducts(p);
    setMovements(m);
  };
  useEffect(() => {
    load();
  }, []);

  const submitAdjust = async (e) => {
    e.preventDefault();
    try {
      await apiFetch(`/products/${adjusting.productId}/adjust-stock`, {
        method: 'POST',
        body: adjusting,
      });
      setAdjusting(null);
      load();
    } catch (err) {
      alert(err.message);
    }
  };

  return (
    <div>
      <ModuleBanner
        title="Inventory & Stock Control"
        subtitle="Real-time stock levels separating Saleable Crockery from Damaged/Broken stock"
      />

      <div className="ufc-card overflow-hidden mb-6">
        <div className="overflow-x-auto">
          <table className="w-full text-sm">
            <thead className="bg-[#0B0B0D] text-[#E8CC6E] text-xs uppercase">
              <tr>
                <th className="px-4 py-3 text-left">Product</th>
                <th className="px-4 py-3 text-left">Category</th>
                <th className="px-4 py-3 text-right">Saleable</th>
                <th className="px-4 py-3 text-right">Damaged</th>
                {canCosts && <th className="px-4 py-3 text-right">Stock Cost Value</th>}
                <th className="px-4 py-3 text-right">Wholesale Value</th>
                {canEdit && <th className="px-4 py-3 text-right">Adjust</th>}
              </tr>
            </thead>
            <tbody>
              {products.map((p) => (
                <tr key={p.id} className="border-b border-[#F4EDE0]">
                  <td className="px-4 py-3">
                    <div className="font-semibold text-[#0B0B0D]">{p.name}</div>
                    <div className="text-xs text-[#5A5344]">{p.sku}</div>
                  </td>
                  <td className="px-4 py-3 text-[#5A5344]">{p.category_name}</td>
                  <td className="px-4 py-3 text-right font-bold text-[#0B0B0D]">
                    {p.saleable_stock}
                  </td>
                  <td className="px-4 py-3 text-right font-semibold text-[#8B2635]">
                    {p.damaged_stock}
                  </td>
                  {canCosts && (
                    <td className="px-4 py-3 text-right text-[#7A5C12]">
                      {fmtMoney(p.stock_cost_value, sym)}
                    </td>
                  )}
                  <td className="px-4 py-3 text-right font-semibold">
                    {fmtMoney(p.stock_wholesale_value, sym)}
                  </td>
                  {canEdit && (
                    <td className="px-4 py-3 text-right">
                      <button
                        onClick={() =>
                          setAdjusting({
                            productId: p.id,
                            productName: p.name,
                            bucket: 'saleable',
                            delta: 1,
                            reason: '',
                          })
                        }
                        className="px-2.5 py-1 rounded border border-[#C9A227]/50 text-xs font-semibold text-[#7A5C12] hover:bg-[#FAF7F0] cursor-pointer"
                      >
                        Adjust
                      </button>
                    </td>
                  )}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>

      <div className="ufc-card p-5">
        <h2 className="font-royal text-lg font-bold text-[#0B0B0D] mb-3">
          Stock Movement Audit Trail
        </h2>
        <div className="overflow-x-auto max-h-80 overflow-y-auto">
          <table className="w-full text-sm">
            <thead className="border-b border-[#C9A227]/40 text-xs uppercase text-[#7A5C12]">
              <tr>
                <th className="py-2 text-left">Timestamp</th>
                <th className="py-2 text-left">Product</th>
                <th className="py-2 text-left">Type</th>
                <th className="py-2 text-left">Bucket</th>
                <th className="py-2 text-right">Qty</th>
                <th className="py-2 text-left">Notes</th>
              </tr>
            </thead>
            <tbody>
              {movements.map((m) => (
                <tr key={m.id} className="border-b border-[#F4EDE0]">
                  <td className="py-2 text-xs text-[#5A5344]">{m.created_at}</td>
                  <td className="py-2 font-medium">{m.product_name}</td>
                  <td className="py-2 text-xs uppercase">{m.movement_type.replace(/_/g, ' ')}</td>
                  <td className="py-2">
                    <StatusBadge status={m.stock_bucket} />
                  </td>
                  <td className="py-2 text-right font-bold">{m.quantity}</td>
                  <td className="py-2 text-xs text-[#5A5344]">{m.notes}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>

      {adjusting && (
        <div className="fixed inset-0 z-50 bg-black/60 flex items-center justify-center p-4">
          <form
            onSubmit={submitAdjust}
            className="bg-white rounded-xl border-2 border-[#C9A227] max-w-md w-full p-6 space-y-4"
          >
            <h3 className="font-royal text-lg font-bold">
              Adjust Stock: {adjusting.productName}
            </h3>
            <Field label="Stock Bucket">
              <select
                value={adjusting.bucket}
                onChange={(e) => setAdjusting({ ...adjusting, bucket: e.target.value })}
                className="w-full px-3 py-2 rounded-lg border border-[#C9A227]/50 text-sm"
              >
                <option value="saleable">Saleable Stock</option>
                <option value="damaged">Damaged Stock</option>
              </select>
            </Field>
            <Field label="Quantity Delta (positive to add, negative to deduct)">
              <input
                type="number"
                required
                value={adjusting.delta}
                onChange={(e) => setAdjusting({ ...adjusting, delta: Number(e.target.value) })}
                className="w-full px-3 py-2 rounded-lg border border-[#C9A227]/50 text-sm"
              />
            </Field>
            <Field label="Reason">
              <input
                required
                value={adjusting.reason}
                onChange={(e) => setAdjusting({ ...adjusting, reason: e.target.value })}
                placeholder="e.g., Physical stock count verification"
                className="w-full px-3 py-2 rounded-lg border border-[#C9A227]/50 text-sm"
              />
            </Field>
            <div className="flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setAdjusting(null)}
                className="px-4 py-2 rounded-lg border border-[#C9A227]/50 text-sm cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="submit"
                className="px-4 py-2 rounded-lg bg-[#0B0B0D] text-[#E8CC6E] border border-[#C9A227] text-sm font-semibold cursor-pointer"
              >
                Apply Adjustment
              </button>
            </div>
          </form>
        </div>
      )}
    </div>
  );
}

export function DamagesPage({ user, settings }) {
  const [logs, setLogs] = useState([]);
  const [products, setProducts] = useState([]);
  const [form, setForm] = useState({
    productId: '',
    quantity: 1,
    source: 'warehouse',
    reason: 'Chipped / broken during handling',
    deductFromSaleable: true,
  });

  const canManage = hasPerm(user, 'manage_damages');
  const canCosts = hasPerm(user, 'view_costs');
  const sym = settings?.currency_symbol || 'Rs.';

  const load = async () => {
    const [d, p] = await Promise.all([apiFetch('/damages'), apiFetch('/products')]);
    setLogs(d);
    setProducts(p);
    if (!form.productId && p.length) {
      setForm((f) => ({ ...f, productId: p[0].id }));
    }
  };
  useEffect(() => {
    load();
  }, []);

  const submitDamage = async (e) => {
    e.preventDefault();
    try {
      await apiFetch('/damages', { method: 'POST', body: form });
      load();
    } catch (err) {
      alert(err.message);
    }
  };

  const dispose = async (id) => {
    try {
      await apiFetch(`/damages/${id}/dispose`, { method: 'POST' });
      load();
    } catch (err) {
      alert(err.message);
    }
  };

  return (
    <div>
      <ModuleBanner
        title="Damaged & Broken Fragile Stock"
        subtitle="Track chipped, cracked, and broken crockery separately from saleable inventory"
      />

      <div className="grid lg:grid-cols-12 gap-6">
        {canManage && (
          <form onSubmit={submitDamage} className="lg:col-span-4 ufc-card p-5 space-y-3 h-fit">
            <h2 className="font-royal text-lg font-bold text-[#0B0B0D] flex items-center gap-2">
              <ShieldAlert className="w-4 h-4 text-[#8B2635]" /> Log Broken Crockery
            </h2>
            <Field label="Product *">
              <select
                value={form.productId}
                onChange={(e) => setForm({ ...form, productId: Number(e.target.value) })}
                className="w-full px-3 py-2 rounded-lg border border-[#C9A227]/50 text-sm"
              >
                {products.map((p) => (
                  <option key={p.id} value={p.id}>
                    {p.name} (Saleable: {p.saleable_stock})
                  </option>
                ))}
              </select>
            </Field>
            <div className="grid grid-cols-2 gap-2">
              <Field label="Quantity *">
                <input
                  type="number"
                  min="1"
                  required
                  value={form.quantity}
                  onChange={(e) => setForm({ ...form, quantity: Number(e.target.value) })}
                  className="w-full px-3 py-2 rounded-lg border border-[#C9A227]/50 text-sm"
                />
              </Field>
              <Field label="Source">
                <select
                  value={form.source}
                  onChange={(e) => setForm({ ...form, source: e.target.value })}
                  className="w-full px-3 py-2 rounded-lg border border-[#C9A227]/50 text-sm"
                >
                  <option value="warehouse">Warehouse</option>
                  <option value="showroom">Showroom</option>
                  <option value="transit">Transit</option>
                </select>
              </Field>
            </div>
            <Field label="Breakage Reason *">
              <input
                required
                value={form.reason}
                onChange={(e) => setForm({ ...form, reason: e.target.value })}
                className="w-full px-3 py-2 rounded-lg border border-[#C9A227]/50 text-sm"
              />
            </Field>
            <label className="inline-flex items-center gap-2 text-xs text-[#5A5344] cursor-pointer">
              <input
                type="checkbox"
                checked={form.deductFromSaleable}
                onChange={(e) => setForm({ ...form, deductFromSaleable: e.target.checked })}
              />
              Deduct from Saleable Stock (move to Damaged)
            </label>
            <button
              type="submit"
              className="w-full py-2 rounded-lg bg-[#8B2635] text-white font-semibold text-sm cursor-pointer"
            >
              Record Damaged Stock
            </button>
          </form>
        )}

        <div className={`${canManage ? 'lg:col-span-8' : 'lg:col-span-12'} ufc-card overflow-hidden`}>
          <table className="w-full text-sm">
            <thead className="bg-[#0B0B0D] text-[#E8CC6E] text-xs uppercase">
              <tr>
                <th className="px-4 py-3 text-left">Date</th>
                <th className="px-4 py-3 text-left">Product</th>
                <th className="px-4 py-3 text-left">Source / Reason</th>
                <th className="px-4 py-3 text-right">Qty</th>
                {canCosts && <th className="px-4 py-3 text-right">Loss Value</th>}
                <th className="px-4 py-3 text-left">Status</th>
                {canManage && <th className="px-4 py-3 text-right">Action</th>}
              </tr>
            </thead>
            <tbody>
              {logs.length === 0 ? (
                <tr>
                  <td colSpan={7} className="py-8 text-center text-[#5A5344]">
                    No breakage logs recorded.
                  </td>
                </tr>
              ) : (
                logs.map((d) => (
                  <tr key={d.id} className="border-b border-[#F4EDE0]">
                    <td className="px-4 py-3 text-xs">{d.logged_date}</td>
                    <td className="px-4 py-3 font-semibold">{d.product_name}</td>
                    <td className="px-4 py-3 text-xs text-[#5A5344]">
                      <span className="uppercase font-semibold">{d.source}:</span> {d.reason}
                    </td>
                    <td className="px-4 py-3 text-right font-bold text-[#8B2635]">{d.quantity}</td>
                    {canCosts && (
                      <td className="px-4 py-3 text-right font-semibold">
                        {fmtMoney(d.total_loss_value, sym)}
                      </td>
                    )}
                    <td className="px-4 py-3">
                      <StatusBadge status={d.status} />
                    </td>
                    {canManage && (
                      <td className="px-4 py-3 text-right">
                        {d.status === 'logged' && (
                          <button
                            onClick={() => dispose(d.id)}
                            className="text-xs font-semibold px-2.5 py-1 rounded border border-[#C9A227]/50 hover:bg-[#FAF7F0] cursor-pointer"
                          >
                            Mark Disposed
                          </button>
                        )}
                      </td>
                    )}
                  </tr>
                ))
              )}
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
