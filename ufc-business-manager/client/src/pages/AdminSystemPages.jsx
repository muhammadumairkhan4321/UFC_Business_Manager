import React, { useEffect, useState } from 'react';
import {
  CheckCircle2,
  DatabaseBackup,
  Download,
  Globe,
  KeyRound,
  Plus,
  RefreshCw,
  Settings as SettingsIcon,
  Shield,
  Upload,
} from 'lucide-react';
import { apiFetch, downloadAuthorizedFile, getStoredToken } from '../api.js';
import { ModuleBanner } from '../components/RoyalOrnament.jsx';

export function UsersPage() {
  const [users, setUsers] = useState([]);
  const [permCatalog, setPermCatalog] = useState([]);
  const [editing, setEditing] = useState(null);

  const load = async () => {
    const [u, perms] = await Promise.all([
      apiFetch('/users'),
      apiFetch('/users/permissions-catalog'),
    ]);
    setUsers(u);
    setPermCatalog(perms);
  };
  useEffect(() => {
    load();
  }, []);

  const save = async (e) => {
    e.preventDefault();
    try {
      if (editing.id) {
        await apiFetch(`/users/${editing.id}`, { method: 'PUT', body: editing });
      } else {
        await apiFetch('/users', { method: 'POST', body: editing });
      }
      setEditing(null);
      load();
    } catch (err) {
      alert(err.message);
    }
  };

  const togglePerm = (p) => {
    const has = editing.permissions.includes(p);
    setEditing({
      ...editing,
      permissions: has ? editing.permissions.filter((x) => x !== p) : [...editing.permissions, p],
    });
  };

  return (
    <div>
      <ModuleBanner
        title="Users & Granular Permissions"
        subtitle="Control Admin and Staff access levels and protect sensitive costs, profits & reports"
        actions={
          <button
            onClick={() =>
              setEditing({
                username: '',
                full_name: '',
                password: '',
                role: 'staff',
                phone: '',
                active: true,
                permissions: ['view_dashboard', 'pos_sell', 'view_invoices', 'manage_customers'],
              })
            }
            className="px-4 py-2 rounded-lg bg-[#C9A227] text-[#0B0B0D] font-semibold text-sm inline-flex items-center gap-2 cursor-pointer"
          >
            <Plus className="w-4 h-4" /> Add Staff / User
          </button>
        }
      />

      <div className="ufc-card overflow-hidden">
        <table className="w-full text-sm">
          <thead className="bg-[#0B0B0D] text-[#E8CC6E] text-xs uppercase">
            <tr>
              <th className="px-4 py-3 text-left">User</th>
              <th className="px-4 py-3 text-left">Role</th>
              <th className="px-4 py-3 text-left">Permissions</th>
              <th className="px-4 py-3 text-left">Status</th>
              <th className="px-4 py-3 text-right">Action</th>
            </tr>
          </thead>
          <tbody>
            {users.map((u) => (
              <tr key={u.id} className="border-b border-[#F4EDE0]">
                <td className="px-4 py-3">
                  <div className="font-semibold text-[#0B0B0D]">{u.full_name}</div>
                  <div className="text-xs text-[#5A5344]">@{u.username}</div>
                </td>
                <td className="px-4 py-3 uppercase font-bold text-xs text-[#7A5C12]">
                  {u.role}
                </td>
                <td className="px-4 py-3 text-xs text-[#5A5344]">
                  {u.role === 'admin'
                    ? 'Full Unrestricted Control'
                    : `${u.permissions.length} granted permissions`}
                </td>
                <td className="px-4 py-3 text-xs font-semibold">
                  {u.active ? 'Active' : 'Disabled'}
                </td>
                <td className="px-4 py-3 text-right">
                  <button
                    onClick={() => setEditing({ ...u, password: '' })}
                    className="px-3 py-1 rounded border border-[#C9A227]/50 text-xs font-semibold text-[#7A5C12] cursor-pointer"
                  >
                    Edit &amp; Permissions
                  </button>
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
            className="bg-white rounded-xl border-2 border-[#C9A227] max-w-2xl w-full p-6 space-y-4 max-h-[90vh] overflow-y-auto"
          >
            <h2 className="font-royal text-xl font-bold flex items-center gap-2">
              <Shield className="w-5 h-5 text-[#C9A227]" />
              {editing.id ? `Edit User @${editing.username}` : 'Create New User'}
            </h2>
            <div className="grid sm:grid-cols-2 gap-3 text-sm">
              {!editing.id && (
                <Field label="Username *">
                  <input
                    required
                    value={editing.username}
                    onChange={(e) => setEditing({ ...editing, username: e.target.value })}
                    className="w-full px-3 py-2 rounded-lg border border-[#C9A227]/50"
                  />
                </Field>
              )}
              <Field label="Full Name *">
                <input
                  required
                  value={editing.full_name}
                  onChange={(e) => setEditing({ ...editing, full_name: e.target.value })}
                  className="w-full px-3 py-2 rounded-lg border border-[#C9A227]/50"
                />
              </Field>
              <Field label="Access Role">
                <select
                  value={editing.role}
                  onChange={(e) => setEditing({ ...editing, role: e.target.value })}
                  className="w-full px-3 py-2 rounded-lg border border-[#C9A227]/50"
                >
                  <option value="staff">Staff (Restricted)</option>
                  <option value="admin">Admin (Full Control)</option>
                </select>
              </Field>
              <Field label={editing.id ? 'New Password (leave blank to keep)' : 'Password *'}>
                <input
                  type="password"
                  required={!editing.id}
                  value={editing.password}
                  onChange={(e) => setEditing({ ...editing, password: e.target.value })}
                  className="w-full px-3 py-2 rounded-lg border border-[#C9A227]/50"
                />
              </Field>
            </div>

            {editing.role === 'staff' && (
              <div>
                <div className="text-xs font-bold uppercase tracking-wider text-[#7A5C12] mb-2">
                  Staff Module &amp; Sensitivity Permissions
                </div>
                <div className="grid sm:grid-cols-3 gap-2 text-xs bg-[#FAF7F0] p-3 rounded-lg border border-[#C9A227]/35">
                  {permCatalog.map((p) => (
                    <label key={p} className="inline-flex items-center gap-2 cursor-pointer">
                      <input
                        type="checkbox"
                        checked={editing.permissions.includes(p)}
                        onChange={() => togglePerm(p)}
                      />
                      <span className={p === 'view_profit' || p === 'view_costs' ? 'font-bold text-[#8B2635]' : ''}>
                        {p.replace(/_/g, ' ')}
                      </span>
                    </label>
                  ))}
                </div>
              </div>
            )}

            <div className="flex justify-end gap-2 pt-3 border-t border-[#F4EDE0]">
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
                Save User
              </button>
            </div>
          </form>
        </div>
      )}
    </div>
  );
}

export function SettingsPage({ onSettingsUpdated }) {
  const [form, setForm] = useState(null);
  const [saved, setSaved] = useState(false);

  useEffect(() => {
    apiFetch('/settings').then(setForm);
  }, []);

  if (!form) return null;

  const save = async (e) => {
    e.preventDefault();
    const updated = await apiFetch('/settings', { method: 'PUT', body: form });
    setForm(updated);
    setSaved(true);
    if (onSettingsUpdated) onSettingsUpdated(updated);
    setTimeout(() => setSaved(false), 3000);
  };

  return (
    <div>
      <ModuleBanner
        title="Settings & Store Configuration"
        subtitle="Configure official UFC business profile, currency, invoice terms & barcode prefix"
      />
      <form onSubmit={save} className="ufc-card p-6 max-w-3xl space-y-4">
        <div className="grid sm:grid-cols-2 gap-4 text-sm">
          <Field label="Business Name">
            <input
              value={form.company_name || ''}
              onChange={(e) => setForm({ ...form, company_name: e.target.value })}
              className="w-full px-3 py-2 rounded-lg border border-[#C9A227]/50"
            />
          </Field>
          <Field label="Brand Tagline">
            <input
              value={form.tagline || ''}
              onChange={(e) => setForm({ ...form, tagline: e.target.value })}
              className="w-full px-3 py-2 rounded-lg border border-[#C9A227]/50"
            />
          </Field>
          <Field label="Phone">
            <input
              value={form.phone || ''}
              onChange={(e) => setForm({ ...form, phone: e.target.value })}
              className="w-full px-3 py-2 rounded-lg border border-[#C9A227]/50"
            />
          </Field>
          <Field label="Email">
            <input
              value={form.email || ''}
              onChange={(e) => setForm({ ...form, email: e.target.value })}
              className="w-full px-3 py-2 rounded-lg border border-[#C9A227]/50"
            />
          </Field>
          <div className="sm:col-span-2">
            <Field label="Showroom / Warehouse Address">
              <input
                value={form.address || ''}
                onChange={(e) => setForm({ ...form, address: e.target.value })}
                className="w-full px-3 py-2 rounded-lg border border-[#C9A227]/50"
              />
            </Field>
          </div>
          <Field label="Currency Symbol">
            <input
              value={form.currency_symbol || 'Rs.'}
              onChange={(e) => setForm({ ...form, currency_symbol: e.target.value })}
              className="w-full px-3 py-2 rounded-lg border border-[#C9A227]/50"
            />
          </Field>
          <Field label="Barcode Prefix (6 digits)">
            <input
              value={form.barcode_prefix || '896400'}
              onChange={(e) => setForm({ ...form, barcode_prefix: e.target.value })}
              className="w-full px-3 py-2 rounded-lg border border-[#C9A227]/50 font-mono"
            />
          </Field>
          <div className="sm:col-span-2">
            <Field label="Invoice Footer Terms">
              <textarea
                rows={2}
                value={form.invoice_footer || ''}
                onChange={(e) => setForm({ ...form, invoice_footer: e.target.value })}
                className="w-full px-3 py-2 rounded-lg border border-[#C9A227]/50"
              />
            </Field>
          </div>
        </div>
        <div className="flex items-center justify-between pt-3">
          {saved ? (
            <span className="text-sm font-semibold text-[#7A5C12] inline-flex items-center gap-1.5">
              <CheckCircle2 className="w-4 h-4" /> Settings saved locally!
            </span>
          ) : (
            <span />
          )}
          <button
            type="submit"
            className="px-5 py-2 rounded-lg bg-[#0B0B0D] text-[#E8CC6E] border border-[#C9A227] font-semibold text-sm inline-flex items-center gap-2 cursor-pointer"
          >
            <SettingsIcon className="w-4 h-4" /> Save Configuration
          </button>
        </div>
      </form>
    </div>
  );
}

export function BackupsPage() {
  const [backups, setBackups] = useState([]);
  const [msg, setMsg] = useState('');

  const load = () => apiFetch('/backups').then(setBackups);
  useEffect(() => {
    load();
  }, []);

  const createSnap = async () => {
    const res = await apiFetch('/backups', { method: 'POST', body: { label: 'manual' } });
    setMsg(`Backup snapshot created: ${res.filename}`);
    load();
  };

  const restoreSnap = async (filename) => {
    if (!confirm(`Restore database from "${filename}"? A pre-restore safety backup will be created automatically.`)) {
      return;
    }
    const res = await apiFetch(`/backups/${encodeURIComponent(filename)}/restore`, {
      method: 'POST',
    });
    setMsg(`Database restored cleanly! Safety backup saved as ${res.safetyBackup}`);
    load();
  };

  const handleUploadRestore = async (e) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const fd = new FormData();
    fd.append('backup', file);
    const res = await fetch('/api/v1/backups/upload-restore', {
      method: 'POST',
      headers: { Authorization: `Bearer ${getStoredToken()}` },
      body: fd,
    });
    const data = await res.json();
    if (!res.ok) alert(data.error);
    else setMsg(`Uploaded & restored backup! Safety snapshot: ${data.safetyBackup}`);
    load();
  };

  return (
    <div>
      <ModuleBanner
        title="Offline Backup & Data Recovery"
        subtitle="Create atomic local SQLite snapshots, download archive files & restore safely"
        actions={
          <button
            onClick={createSnap}
            className="px-4 py-2 rounded-lg bg-[#C9A227] text-[#0B0B0D] font-semibold text-sm inline-flex items-center gap-2 cursor-pointer"
          >
            <DatabaseBackup className="w-4 h-4" /> Create Backup Now
          </button>
        }
      />

      {msg && (
        <div className="mb-4 p-3 rounded-lg bg-[#FAF7F0] border border-[#C9A227] text-sm font-medium text-[#7A5C12]">
          {msg}
        </div>
      )}

      <div className="ufc-card p-5 mb-5 flex flex-wrap items-center justify-between gap-4">
        <div>
          <h3 className="font-royal text-lg font-bold">Restore from External Backup File</h3>
          <p className="text-xs text-[#5A5344]">
            Upload any previously downloaded <code>.sqlite</code> UFC backup file. A safety snapshot of current data is saved before restoring.
          </p>
        </div>
        <label className="px-4 py-2 rounded-lg bg-[#0B0B0D] text-[#E8CC6E] border border-[#C9A227] text-sm font-semibold inline-flex items-center gap-2 cursor-pointer">
          <Upload className="w-4 h-4" /> Upload &amp; Restore .sqlite
          <input type="file" accept=".sqlite,.db" onChange={handleUploadRestore} className="hidden" />
        </label>
      </div>

      <div className="ufc-card overflow-hidden">
        <table className="w-full text-sm">
          <thead className="bg-[#0B0B0D] text-[#E8CC6E] text-xs uppercase">
            <tr>
              <th className="px-4 py-3 text-left">Snapshot File</th>
              <th className="px-4 py-3 text-left">Created At</th>
              <th className="px-4 py-3 text-right">Size</th>
              <th className="px-4 py-3 text-right">Actions</th>
            </tr>
          </thead>
          <tbody>
            {backups.length === 0 ? (
              <tr>
                <td colSpan={4} className="py-8 text-center text-[#5A5344]">
                  No backups yet. Click "Create Backup Now" to create your first snapshot.
                </td>
              </tr>
            ) : (
              backups.map((b) => (
                <tr key={b.filename} className="border-b border-[#F4EDE0]">
                  <td className="px-4 py-3 font-mono text-xs font-semibold">{b.filename}</td>
                  <td className="px-4 py-3 text-xs text-[#5A5344]">
                    {new Date(b.createdAt).toLocaleString()}
                  </td>
                  <td className="px-4 py-3 text-right text-xs">
                    {(b.sizeBytes / 1024).toFixed(1)} KB
                  </td>
                  <td className="px-4 py-3 text-right space-x-2">
                    <button
                      onClick={() =>
                        downloadAuthorizedFile(
                          `/backups/${encodeURIComponent(b.filename)}/download`,
                          b.filename
                        )
                      }
                      className="px-3 py-1 rounded border border-[#C9A227]/50 text-xs font-semibold inline-flex items-center gap-1 cursor-pointer"
                    >
                      <Download className="w-3.5 h-3.5" /> Download
                    </button>
                    <button
                      onClick={() => restoreSnap(b.filename)}
                      className="px-3 py-1 rounded bg-[#0B0B0D] text-[#E8CC6E] text-xs font-semibold cursor-pointer"
                    >
                      Restore
                    </button>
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

export function WebsiteSyncPage() {
  const [status, setStatus] = useState(null);
  const [preview, setPreview] = useState(null);

  const load = () => apiFetch('/website-sync').then(setStatus);
  useEffect(() => {
    load();
  }, []);

  if (!status) return null;

  const saveConfig = async (e) => {
    e.preventDefault();
    const updated = await apiFetch('/website-sync', {
      method: 'PUT',
      body: {
        enabled: status.enabled,
        apiUrl: status.apiUrl,
        webhookUrl: status.webhookUrl,
      },
    });
    setStatus(updated);
  };

  const regenKey = async () => {
    const updated = await apiFetch('/website-sync', {
      method: 'PUT',
      body: { regenerateKey: true },
    });
    setStatus(updated);
  };

  const runPreview = async () => {
    const res = await apiFetch('/website-sync/preview', { method: 'POST' });
    setPreview(res);
    load();
  };

  return (
    <div>
      <ModuleBanner
        title="Future Website Integration Hub"
        subtitle="Clean API & catalog sync architecture prepared for future e-commerce store connection"
      />

      <div className="grid lg:grid-cols-12 gap-6">
        <form onSubmit={saveConfig} className="lg:col-span-6 ufc-card p-6 space-y-4">
          <div className="flex items-center justify-between">
            <h2 className="font-royal text-lg font-bold flex items-center gap-2">
              <Globe className="w-5 h-5 text-[#C9A227]" /> Integration Configuration
            </h2>
            <span className="text-xs px-2.5 py-1 rounded-full bg-[#FAF7F0] border border-[#C9A227]/50 text-[#7A5C12] font-semibold">
              {status.enabled ? 'Sync Ready / Enabled' : 'Offline Mode (Disabled)'}
            </span>
          </div>

          <label className="flex items-center gap-2.5 text-sm font-medium cursor-pointer p-3 rounded-lg bg-[#FAF7F0] border border-[#C9A227]/35">
            <input
              type="checkbox"
              checked={status.enabled}
              onChange={(e) => setStatus({ ...status, enabled: e.target.checked })}
            />
            Enable Future Website Catalog &amp; Order Sync (Leave off for pure offline operation)
          </label>

          <Field label="Target Website API Endpoint URL">
            <input
              value={status.apiUrl}
              onChange={(e) => setStatus({ ...status, apiUrl: e.target.value })}
              placeholder="https://shop.umairforeigncrockery.com/api/sync"
              className="w-full px-3 py-2 rounded-lg border border-[#C9A227]/50 text-sm"
            />
          </Field>

          <Field label="Order Webhook Callback URL">
            <input
              value={status.webhookUrl}
              onChange={(e) => setStatus({ ...status, webhookUrl: e.target.value })}
              placeholder="https://shop.umairforeigncrockery.com/webhooks/ufc"
              className="w-full px-3 py-2 rounded-lg border border-[#C9A227]/50 text-sm"
            />
          </Field>

          <Field label="UFC Integration API Key">
            <div className="flex gap-2">
              <input
                readOnly
                value={status.apiKey}
                className="flex-1 px-3 py-2 rounded-lg border border-[#C9A227]/40 bg-[#FAF7F0] font-mono text-xs"
              />
              <button
                type="button"
                onClick={regenKey}
                className="px-3 py-2 rounded-lg border border-[#C9A227] text-xs font-semibold inline-flex items-center gap-1 cursor-pointer"
              >
                <KeyRound className="w-3.5 h-3.5" /> Rotate
              </button>
            </div>
          </Field>

          <div className="flex gap-3 pt-2">
            <button
              type="submit"
              className="px-5 py-2 rounded-lg bg-[#0B0B0D] text-[#E8CC6E] border border-[#C9A227] text-sm font-semibold cursor-pointer"
            >
              Save Integration Config
            </button>
            <button
              type="button"
              onClick={runPreview}
              className="px-4 py-2 rounded-lg border border-[#C9A227] text-sm font-semibold text-[#7A5C12] inline-flex items-center gap-1.5 cursor-pointer"
            >
              <RefreshCw className="w-4 h-4" /> Test Catalog Payload
            </button>
          </div>
        </form>

        <div className="lg:col-span-6 ufc-card p-6 space-y-4">
          <h3 className="font-royal text-lg font-bold">Sync Readiness Summary</h3>
          <div className="grid grid-cols-2 gap-3 text-sm">
            <div className="p-3.5 rounded-lg bg-[#FAF7F0] border border-[#C9A227]/35">
              <div className="text-xs text-[#5A5344]">Sync-Eligible Products</div>
              <div className="text-xl font-bold text-[#0B0B0D] mt-1">
                {status.syncEligibleProducts} / {status.totalActiveProducts}
              </div>
            </div>
            <div className="p-3.5 rounded-lg bg-[#FAF7F0] border border-[#C9A227]/35">
              <div className="text-xs text-[#5A5344]">Security Guard</div>
              <div className="text-xs font-bold text-[#7A5C12] mt-1">
                Costs &amp; Profit Strictly Excluded from Web Payloads
              </div>
            </div>
          </div>

          {preview && (
            <div className="p-3 rounded-lg bg-[#0B0B0D] text-[#E8CC6E] text-xs font-mono max-h-56 overflow-y-auto">
              <div className="mb-1 font-bold">
                Preview Export ({preview.productCount} products, saleable stock only):
              </div>
              <pre>{JSON.stringify(preview.products.slice(0, 3), null, 2)}</pre>
            </div>
          )}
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
