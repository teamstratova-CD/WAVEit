import React, { useEffect, useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import {
  ResponsiveContainer,
  BarChart,
  Bar,
  XAxis,
  YAxis,
  Tooltip,
  CartesianGrid,
} from 'recharts';
import { Trash2 } from 'lucide-react';
import { AdminLayout } from '../../components/AdminLayout';
import { ConfirmDialog } from '../../components/ConfirmDialog';
import { StatusText } from '../../components/StatusText';
import { useAuth } from '../../components/AuthContext';
import { useToast } from '../../components/ToastContext';
import {
  addDomain,
  deleteProductType,
  getPublicSettings,
  listAbuseReports,
  listActivationLocks,
  listAuditLogs,
  listCustomers,
  listDomains,
  listMergedProducts,
  listProductTypes,
  listSupportTickets,
  saveCustomer,
  savePublicSettings,
  setDefaultDomain,
  updateAbuseReportStatus,
  updateSupportTicketStatus,
  upsertProductType,
} from '../../services/waveitApi';
import type {
  AbuseReport,
  ActivationLock,
  AuditLogEntry,
  CustomerRecord,
  DomainConfig,
  MergedProduct,
  PlatformSettings,
  ProductType,
  QrErrorCorrection,
  SupportTicket,
} from '../../types/waveit';
import { downloadCsv } from '../../utils/csvExport';

// 1. Activation Keys
export function AdminActivationKeysPage() {
  const [locks, setLocks] = useState<ActivationLock[]>([]);
  const [filter, setFilter] = useState('all');
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    listActivationLocks()
      .then(setLocks)
      .finally(() => setLoading(false));
  }, []);

  const filtered = locks.filter((l) => filter === 'all' || l.keyStatus === filter);
  const unusedCount = locks.filter((l) => l.keyStatus === 'unused').length;
  const consumedCount = locks.filter((l) => l.keyStatus === 'consumed').length;
  const revokedCount = locks.filter((l) => l.keyStatus === 'revoked').length;

  const renderKeyStatusBadge = (status: ActivationLock['keyStatus']) => {
    if (status === 'consumed') {
      return (
        <span className="inline-flex items-center px-2.5 py-0.5 rounded-full text-[11px] font-semibold bg-emerald-100 text-emerald-800 dark:bg-emerald-950/60 dark:text-emerald-300 border border-emerald-200 dark:border-emerald-800">
          Consumed
        </span>
      );
    }
    if (status === 'revoked') {
      return (
        <span className="inline-flex items-center px-2.5 py-0.5 rounded-full text-[11px] font-semibold bg-red-100 text-red-800 dark:bg-red-950/60 dark:text-red-300 border border-red-200 dark:border-red-800">
          Revoked
        </span>
      );
    }
    return (
      <span className="inline-flex items-center px-2.5 py-0.5 rounded-full text-[11px] font-semibold bg-blue-100 text-blue-800 dark:bg-blue-950/60 dark:text-blue-300 border border-blue-200 dark:border-blue-800">
        Unused
      </span>
    );
  };

  return (
    <AdminLayout title="Activation Keys" breadcrumb="Admin / Activation Keys">
      <div className="mb-5 flex flex-wrap items-center justify-between gap-3">
        <div>
          <p className="text-sm text-slate-600 dark:text-slate-400">
            Activation keys are stored as SHA-256 hashes only. Plaintext keys are never retrievable
            after one-time batch export.
          </p>
          {!loading && (
            <div className="mt-2 flex flex-wrap items-center gap-4 text-xs text-slate-500 dark:text-slate-400 tabular-nums">
              <span>
                Total: <strong className="text-slate-900 dark:text-white">{locks.length}</strong>
              </span>
              <span>
                Unused: <strong className="text-blue-700 dark:text-blue-400">{unusedCount}</strong>
              </span>
              <span>
                Consumed:{' '}
                <strong className="text-emerald-700 dark:text-emerald-400">{consumedCount}</strong>
              </span>
              <span>
                Revoked: <strong className="text-red-700 dark:text-red-400">{revokedCount}</strong>
              </span>
            </div>
          )}
        </div>
        <select
          aria-label="Filter key status"
          value={filter}
          onChange={(e) => setFilter(e.target.value)}
          className="px-3 py-2 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-[#111827] text-sm"
        >
          <option value="all">All statuses</option>
          <option value="unused">Unused</option>
          <option value="consumed">Consumed</option>
          <option value="revoked">Revoked</option>
        </select>
      </div>

      <div className="bg-white dark:bg-[#111827] border border-slate-200 dark:border-slate-800 rounded-xl overflow-x-auto">
        <table className="w-full text-sm text-left">
          <thead className="border-b border-slate-200 dark:border-slate-800 text-xs text-slate-500">
            <tr>
              <th className="py-3 px-4 font-medium">Card ID</th>
              <th className="py-3 px-4 font-medium">Key Hint</th>
              <th className="py-3 px-4 font-medium">Status</th>
              <th className="py-3 px-4 font-medium">Issued</th>
              <th className="py-3 px-4 font-medium">Used / Revoked</th>
              <th className="py-3 px-4 font-medium text-right">Action</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
            {loading ? (
              <tr>
                <td colSpan={6} className="py-10 text-center text-slate-400">
                  Loading keys...
                </td>
              </tr>
            ) : filtered.length === 0 ? (
              <tr>
                <td colSpan={6} className="py-10 text-center text-slate-500">
                  No activation key records found.
                </td>
              </tr>
            ) : (
              filtered.map((l) => (
                <tr key={l.keyHash}>
                  <td className="py-3 px-4 font-mono font-medium">{l.cardCode}</td>
                  <td className="py-3 px-4 font-mono text-xs text-slate-500">
                    {l.keyHint || l.keyHash.slice(0, 8)}
                  </td>
                  <td className="py-3 px-4">{renderKeyStatusBadge(l.keyStatus)}</td>
                  <td className="py-3 px-4 text-xs text-slate-500 tabular-nums">
                    {new Date(l.createdAt).toLocaleDateString()}
                  </td>
                  <td className="py-3 px-4 text-xs text-slate-500 tabular-nums whitespace-nowrap">
                    {l.consumedAt
                      ? new Date(l.consumedAt).toLocaleString()
                      : l.revokedAt
                      ? new Date(l.revokedAt).toLocaleString()
                      : '—'}
                  </td>
                  <td className="py-3 px-4 text-right">
                    <Link
                      to={`/admin/products/${l.cardCode}`}
                      className="text-xs font-medium text-[#2563EB] hover:underline"
                    >
                      Manage →
                    </Link>
                  </td>
                </tr>
              ))
            )}
          </tbody>
        </table>
      </div>
    </AdminLayout>
  );
}

// 2. Customers & Detail
export function AdminCustomersPage() {
  const { adminUser } = useAuth();
  const { notify } = useToast();
  const [customers, setCustomers] = useState<CustomerRecord[]>([]);
  const [products, setProducts] = useState<MergedProduct[]>([]);
  const [name, setName] = useState('');
  const [business, setBusiness] = useState('');
  const [email, setEmail] = useState('');
  const [phone, setPhone] = useState('');
  const [busy, setBusy] = useState(false);

  const load = () =>
    Promise.all([listCustomers(), listMergedProducts()]).then(([c, p]) => {
      setCustomers(c);
      setProducts(p);
    });

  useEffect(() => {
    load();
  }, []);

  const handleAdd = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!adminUser || !name.trim()) return;
    setBusy(true);
    try {
      await saveCustomer(
        { customerName: name, businessName: business, email, phone },
        adminUser.uid
      );
      setName('');
      setBusiness('');
      setEmail('');
      setPhone('');
      notify('Customer added.', 'success');
      await load();
    } finally {
      setBusy(false);
    }
  };

  return (
    <AdminLayout title="Customers" breadcrumb="Admin / Customers">
      <div className="grid lg:grid-cols-12 gap-6">
        <form
          onSubmit={handleAdd}
          className="lg:col-span-4 bg-white dark:bg-[#111827] border border-slate-200 dark:border-slate-800 rounded-xl p-6 space-y-4 h-fit"
        >
          <h2 className="text-sm font-semibold">Add customer record</h2>
          <div>
            <label htmlFor="c-name" className="block text-xs text-slate-500 mb-1">
              Customer name
            </label>
            <input
              id="c-name"
              required
              value={name}
              onChange={(e) => setName(e.target.value)}
              className="w-full px-3 py-2 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 text-sm"
            />
          </div>
          <div>
            <label htmlFor="c-biz" className="block text-xs text-slate-500 mb-1">
              Business name (optional)
            </label>
            <input
              id="c-biz"
              value={business}
              onChange={(e) => setBusiness(e.target.value)}
              className="w-full px-3 py-2 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 text-sm"
            />
          </div>
          <div>
            <label htmlFor="c-email" className="block text-xs text-slate-500 mb-1">
              Email (optional)
            </label>
            <input
              id="c-email"
              type="email"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              className="w-full px-3 py-2 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 text-sm"
            />
          </div>
          <div>
            <label htmlFor="c-phone" className="block text-xs text-slate-500 mb-1">
              Phone (optional)
            </label>
            <input
              id="c-phone"
              value={phone}
              onChange={(e) => setPhone(e.target.value)}
              className="w-full px-3 py-2 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 text-sm"
            />
          </div>
          <button
            type="submit"
            disabled={busy}
            className="w-full py-2.5 rounded-lg bg-[#2563EB] text-white text-sm font-medium hover:bg-[#1D4ED8] cursor-pointer"
          >
            Save Customer
          </button>
        </form>

        <div className="lg:col-span-8 bg-white dark:bg-[#111827] border border-slate-200 dark:border-slate-800 rounded-xl overflow-x-auto">
          <table className="w-full text-sm text-left">
            <thead className="border-b border-slate-200 dark:border-slate-800 text-xs text-slate-500">
              <tr>
                <th className="py-3 px-4 font-medium">Customer</th>
                <th className="py-3 px-4 font-medium">Contact</th>
                <th className="py-3 px-4 font-medium text-right">Products</th>
                <th className="py-3 px-4 font-medium text-right">Action</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
              {customers.length === 0 ? (
                <tr>
                  <td colSpan={4} className="py-10 text-center text-slate-500">
                    No customer records yet.
                  </td>
                </tr>
              ) : (
                customers.map((c) => {
                  const count = products.filter((p) => p.customerId === c.id).length;
                  return (
                    <tr key={c.id}>
                      <td className="py-3 px-4">
                        <div className="font-medium">{c.customerName}</div>
                        {c.businessName && (
                          <div className="text-xs text-slate-500">{c.businessName}</div>
                        )}
                      </td>
                      <td className="py-3 px-4 text-xs text-slate-500">
                        {c.email || c.phone || '—'}
                      </td>
                      <td className="py-3 px-4 text-right tabular-nums">{count}</td>
                      <td className="py-3 px-4 text-right">
                        <Link
                          to={`/admin/customers/${c.id}`}
                          className="text-xs font-medium text-[#2563EB] hover:underline"
                        >
                          View →
                        </Link>
                      </td>
                    </tr>
                  );
                })
              )}
            </tbody>
          </table>
        </div>
      </div>
    </AdminLayout>
  );
}

export function AdminCustomerDetailPage() {
  const { id } = useParams<{ id: string }>();
  const [customer, setCustomer] = useState<CustomerRecord | null>(null);
  const [products, setProducts] = useState<MergedProduct[]>([]);

  useEffect(() => {
    Promise.all([listCustomers(), listMergedProducts()]).then(([c, p]) => {
      setCustomer(c.find((x) => x.id === id) || null);
      setProducts(p.filter((x) => x.customerId === id));
    });
  }, [id]);

  return (
    <AdminLayout
      title={customer?.customerName || 'Customer'}
      breadcrumb="Admin / Customers / Detail"
    >
      {!customer ? (
        <p className="text-sm text-slate-500">Customer not found.</p>
      ) : (
        <div className="space-y-6">
          <div className="bg-white dark:bg-[#111827] border border-slate-200 dark:border-slate-800 rounded-xl p-6 grid sm:grid-cols-3 gap-4 text-sm">
            <div>
              <div className="text-xs text-slate-500">Business</div>
              <div className="font-medium mt-0.5">{customer.businessName || '—'}</div>
            </div>
            <div>
              <div className="text-xs text-slate-500">Email</div>
              <div className="font-medium mt-0.5">{customer.email || '—'}</div>
            </div>
            <div>
              <div className="text-xs text-slate-500">Phone</div>
              <div className="font-medium mt-0.5">{customer.phone || '—'}</div>
            </div>
          </div>

          <div className="bg-white dark:bg-[#111827] border border-slate-200 dark:border-slate-800 rounded-xl overflow-x-auto">
            <div className="px-5 py-4 border-b border-slate-200 dark:border-slate-800 text-sm font-semibold">
              Assigned products ({products.length})
            </div>
            <table className="w-full text-sm text-left">
              <thead className="border-b border-slate-200 dark:border-slate-800 text-xs text-slate-500">
                <tr>
                  <th className="py-3 px-4 font-medium">Card ID</th>
                  <th className="py-3 px-4 font-medium">Type</th>
                  <th className="py-3 px-4 font-medium">Status</th>
                  <th className="py-3 px-4 font-medium text-right">Scans</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                {products.length === 0 ? (
                  <tr>
                    <td colSpan={4} className="py-8 text-center text-slate-500">
                      No products assigned yet.
                    </td>
                  </tr>
                ) : (
                  products.map((p) => (
                    <tr key={p.cardCode}>
                      <td className="py-3 px-4 font-mono">
                        <Link
                          to={`/admin/products/${p.cardCode}`}
                          className="text-[#2563EB] hover:underline"
                        >
                          {p.cardCode}
                        </Link>
                      </td>
                      <td className="py-3 px-4 text-xs">{p.productTypeName}</td>
                      <td className="py-3 px-4">
                        <StatusText status={p.cardStatus} />
                      </td>
                      <td className="py-3 px-4 text-right tabular-nums">{p.scanCount}</td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>
        </div>
      )}
    </AdminLayout>
  );
}

// 3. Analytics
export function AdminAnalyticsPage() {
  const [products, setProducts] = useState<MergedProduct[]>([]);

  useEffect(() => {
    listMergedProducts().then((p) => {
      setProducts(p);
    });
  }, []);

  const totalScans = products.reduce((s, p) => s + (p.scanCount || 0), 0);
  const scannedCount = products.filter((p) => (p.scanCount || 0) > 0).length;
  const topProducts = [...products].sort((a, b) => b.scanCount - a.scanCount).slice(0, 12);
  const topChartData = topProducts
    .filter((p) => p.scanCount > 0)
    .slice(0, 8)
    .map((p) => ({ name: p.cardCode, scans: p.scanCount }));

  const exportAnalytics = () => {
    downloadCsv(
      'waveit-scan-totals.csv',
      ['Product ID', 'Type', 'Status', 'Destination', 'Total Scans', 'Last Scanned'],
      topProducts.map((p) => [
        p.cardCode,
        p.productTypeName,
        p.cardStatus,
        p.destinationUrl,
        p.scanCount,
        p.lastScannedAt || '',
      ])
    );
  };

  return (
    <AdminLayout
      title="Analytics"
      breadcrumb="Admin / Analytics"
      actions={
        <button
          type="button"
          onClick={exportAnalytics}
          className="px-3 py-1.5 rounded-lg border border-slate-300 dark:border-slate-700 text-xs font-medium cursor-pointer"
        >
          Export CSV
        </button>
      }
    >
      <div className="grid grid-cols-2 lg:grid-cols-3 gap-4 mb-6">
        <div className="bg-white dark:bg-[#111827] border border-slate-200 dark:border-slate-800 rounded-xl p-5">
          <div className="text-xs text-slate-500">Total scans</div>
          <div className="text-3xl font-bold tabular-nums mt-1">{totalScans}</div>
        </div>
        <div className="bg-white dark:bg-[#111827] border border-slate-200 dark:border-slate-800 rounded-xl p-5">
          <div className="text-xs text-slate-500">Products scanned</div>
          <div className="text-3xl font-bold tabular-nums mt-1">{scannedCount}</div>
        </div>
        <div className="bg-white dark:bg-[#111827] border border-slate-200 dark:border-slate-800 rounded-xl p-5 col-span-2 lg:col-span-1">
          <div className="text-xs text-slate-500">Storage mode</div>
          <p className="text-xs text-slate-600 dark:text-slate-400 mt-1.5 leading-relaxed">
            Lean tracking enabled: per-scan event logs are turned off to save storage while live
            scan totals and last scan times remain active.
          </p>
        </div>
      </div>

      <div className="bg-white dark:bg-[#111827] border border-slate-200 dark:border-slate-800 rounded-xl p-6 mb-6">
        <h2 className="text-sm font-semibold mb-4">Top scanned products</h2>
        {topChartData.length === 0 ? (
          <p className="text-sm text-slate-400 py-14 text-center">No scans recorded yet.</p>
        ) : (
          <div className="h-64">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={topChartData}>
                <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" vertical={false} />
                <XAxis dataKey="name" tick={{ fontSize: 11, fill: '#64748b' }} axisLine={false} tickLine={false} />
                <YAxis allowDecimals={false} tick={{ fontSize: 11, fill: '#64748b' }} axisLine={false} tickLine={false} />
                <Tooltip />
                <Bar dataKey="scans" fill="#2563EB" radius={[4, 4, 0, 0]} />
              </BarChart>
            </ResponsiveContainer>
          </div>
        )}
      </div>

      <div className="bg-white dark:bg-[#111827] border border-slate-200 dark:border-slate-800 rounded-xl overflow-x-auto">
        <div className="px-5 py-4 border-b border-slate-200 dark:border-slate-800 text-sm font-semibold">
          Most scanned products
        </div>
        <table className="w-full text-sm text-left">
          <thead className="border-b border-slate-200 dark:border-slate-800 text-xs text-slate-500">
            <tr>
              <th className="py-3 px-4 font-medium">Card ID</th>
              <th className="py-3 px-4 font-medium">Type</th>
              <th className="py-3 px-4 font-medium">Destination</th>
              <th className="py-3 px-4 font-medium">Last scanned</th>
              <th className="py-3 px-4 font-medium text-right">Scans</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
            {topProducts.length === 0 ? (
              <tr>
                <td colSpan={5} className="py-8 text-center text-slate-500">
                  No products yet.
                </td>
              </tr>
            ) : (
              topProducts.map((p) => (
                <tr key={p.cardCode}>
                  <td className="py-3 px-4 font-mono">
                    <Link to={`/admin/products/${p.cardCode}`} className="text-[#2563EB] hover:underline">
                      {p.cardCode}
                    </Link>
                  </td>
                  <td className="py-3 px-4 text-xs">{p.productTypeName}</td>
                  <td className="py-3 px-4 text-xs text-slate-500 max-w-sm truncate">
                    {p.destinationUrl || '—'}
                  </td>
                  <td className="py-3 px-4 text-xs text-slate-500 whitespace-nowrap">
                    {p.lastScannedAt ? new Date(p.lastScannedAt).toLocaleString() : '—'}
                  </td>
                  <td className="py-3 px-4 text-right tabular-nums font-medium">{p.scanCount}</td>
                </tr>
              ))
            )}
          </tbody>
        </table>
      </div>
    </AdminLayout>
  );
}

// 4. Product Types
export function AdminProductTypesPage() {
  const { adminUser } = useAuth();
  const { notify } = useToast();
  const [types, setTypes] = useState<ProductType[]>([]);
  const [name, setName] = useState('');
  const [description, setDescription] = useState('');
  const [dimensions, setDimensions] = useState('85.60 × 53.98 mm (CR80)');
  const [deleteTarget, setDeleteTarget] = useState<ProductType | null>(null);
  const [deleting, setDeleting] = useState(false);
  const [deleteError, setDeleteError] = useState('');

  const load = () => listProductTypes().then(setTypes);
  useEffect(() => {
    load();
  }, []);

  const handleAdd = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!adminUser || !name.trim()) return;
    setDeleteError('');
    const slug = name
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, '-')
      .replace(/^-|-$/g, '')
      .slice(0, 64);
    await upsertProductType(
      { slug, name: name.trim(), description: description.trim(), defaultDimensions: dimensions, nfcCompatible: true, isActive: true },
      adminUser.uid,
      true
    );
    setName('');
    setDescription('');
    notify('Product type saved.', 'success');
    await load();
  };

  const handleConfirmDelete = async () => {
    if (!adminUser || !deleteTarget) return;
    setDeleting(true);
    setDeleteError('');
    try {
      await deleteProductType(deleteTarget.slug, deleteTarget.name, adminUser.uid);
      notify(`Deleted product type "${deleteTarget.name}".`, 'success');
      setDeleteTarget(null);
      await load();
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Unable to delete this product type.';
      setDeleteTarget(null);
      setDeleteError(msg);
      notify(msg, 'error');
    } finally {
      setDeleting(false);
    }
  };

  return (
    <AdminLayout title="Product Types" breadcrumb="Admin / Product Types">
      <div className="grid lg:grid-cols-12 gap-6">
        <form
          onSubmit={handleAdd}
          className="lg:col-span-4 bg-white dark:bg-[#111827] border border-slate-200 dark:border-slate-800 rounded-xl p-6 space-y-4 h-fit"
        >
          <h2 className="text-sm font-semibold">Add product type</h2>
          <input
            required
            placeholder="Type name"
            value={name}
            onChange={(e) => setName(e.target.value)}
            className="w-full px-3 py-2 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 text-sm"
          />
          <textarea
            rows={2}
            placeholder="Short description"
            value={description}
            onChange={(e) => setDescription(e.target.value)}
            className="w-full px-3 py-2 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 text-sm"
          />
          <input
            placeholder="Dimensions"
            value={dimensions}
            onChange={(e) => setDimensions(e.target.value)}
            className="w-full px-3 py-2 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 text-sm"
          />
          <button
            type="submit"
            className="w-full py-2.5 rounded-lg bg-[#2563EB] text-white text-sm font-medium cursor-pointer"
          >
            Save Type
          </button>
        </form>

        <div className="lg:col-span-8 space-y-3">
          {deleteError && (
            <div
              role="alert"
              className="rounded-lg border border-rose-200 dark:border-rose-900 bg-rose-50 dark:bg-rose-950/30 px-4 py-3 text-sm text-rose-800 dark:text-rose-200 flex items-start justify-between gap-3"
            >
              <span>{deleteError}</span>
              <button
                type="button"
                onClick={() => setDeleteError('')}
                className="text-xs font-medium underline shrink-0 cursor-pointer"
              >
                Dismiss
              </button>
            </div>
          )}

          <div className="bg-white dark:bg-[#111827] border border-slate-200 dark:border-slate-800 rounded-xl divide-y divide-slate-100 dark:divide-slate-800">
            {types.length === 0 ? (
              <div className="p-6 text-sm text-slate-500">No product types added yet.</div>
            ) : (
              types.map((pt) => (
                <div key={pt.slug} className="p-4 flex items-start justify-between gap-4">
                  <div className="min-w-0">
                    <div className="font-medium text-sm">{pt.name}</div>
                    <div className="text-xs text-slate-500 mt-0.5">{pt.description}</div>
                    {pt.defaultDimensions && (
                      <div className="text-xs text-slate-400 mt-1">{pt.defaultDimensions}</div>
                    )}
                  </div>
                  <div className="flex items-center gap-3 shrink-0">
                    <span className="text-xs font-mono text-slate-400 hidden sm:inline">{pt.slug}</span>
                    <button
                      type="button"
                      aria-label={`Delete ${pt.name}`}
                      onClick={() => {
                        setDeleteError('');
                        setDeleteTarget(pt);
                      }}
                      className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg border border-rose-200 dark:border-rose-900/70 text-xs font-medium text-rose-700 dark:text-rose-300 hover:bg-rose-50 dark:hover:bg-rose-950/40 cursor-pointer"
                    >
                      <Trash2 className="w-3.5 h-3.5" aria-hidden="true" />
                      Delete
                    </button>
                  </div>
                </div>
              ))
            )}
          </div>
        </div>
      </div>

      <ConfirmDialog
        open={Boolean(deleteTarget)}
        title="Delete product type?"
        description={
          deleteTarget
            ? `Are you sure you want to delete "${deleteTarget.name}"? This cannot be undone.`
            : ''
        }
        confirmLabel="Delete"
        danger
        busy={deleting}
        onConfirm={handleConfirmDelete}
        onCancel={() => {
          if (!deleting) setDeleteTarget(null);
        }}
      />
    </AdminLayout>
  );
}

// 5. Domain Settings
export function AdminDomainsPage() {
  const { adminUser } = useAuth();
  const { notify } = useToast();
  const [domains, setDomains] = useState<DomainConfig[]>([]);
  const [products, setProducts] = useState<MergedProduct[]>([]);
  const [hostname, setHostname] = useState('');
  const [notes, setNotes] = useState('');

  const load = () =>
    Promise.all([listDomains(), listMergedProducts()]).then(([d, p]) => {
      setDomains(d);
      setProducts(p);
    });

  useEffect(() => {
    load();
  }, []);

  const handleAdd = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!adminUser || !hostname.trim()) return;
    await addDomain({ hostname, protocol: 'https', notes }, adminUser.uid);
    setHostname('');
    setNotes('');
    notify('Domain added with pending verification status.', 'success');
    await load();
  };

  return (
    <AdminLayout title="Domain Settings" breadcrumb="Admin / Settings / Domains">
      <div className="mb-6 p-4 rounded-xl bg-amber-50 dark:bg-amber-950/30 border border-amber-200 dark:border-amber-900 text-sm text-amber-900 dark:text-amber-200 leading-relaxed">
        Changing the default domain affects <strong>future batches only</strong>. Existing printed
        QR codes keep their original permanent URLs. Adding a domain here does not purchase it or
        configure DNS automatically—add the domain in your hosting provider and configure DNS
        records there.
      </div>

      <div className="grid lg:grid-cols-12 gap-6">
        <form
          onSubmit={handleAdd}
          className="lg:col-span-4 bg-white dark:bg-[#111827] border border-slate-200 dark:border-slate-800 rounded-xl p-6 space-y-4 h-fit"
        >
          <h2 className="text-sm font-semibold">Add custom redirect domain</h2>
          <input
            required
            placeholder="tap.yourdomain.com"
            value={hostname}
            onChange={(e) => setHostname(e.target.value)}
            className="w-full px-3 py-2 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 font-mono text-sm"
          />
          <textarea
            rows={2}
            placeholder="DNS / hosting notes"
            value={notes}
            onChange={(e) => setNotes(e.target.value)}
            className="w-full px-3 py-2 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 text-sm"
          />
          <button
            type="submit"
            className="w-full py-2.5 rounded-lg bg-[#2563EB] text-white text-sm font-medium cursor-pointer"
          >
            Register Domain
          </button>

          <div className="pt-4 border-t border-slate-100 dark:border-slate-800 text-xs text-slate-500 space-y-1.5">
            <div className="font-semibold text-slate-700 dark:text-slate-300">
              DNS Configuration Guide
            </div>
            <p>1. Add your hostname in your hosting provider (Vercel, Cloud Run, etc.).</p>
            <p>2. Point a CNAME (subdomain) or A/AAAA record (apex) per your host instructions.</p>
            <p>3. Confirm HTTPS TLS certificate provisioning completes before printing.</p>
          </div>
        </form>

        <div className="lg:col-span-8 bg-white dark:bg-[#111827] border border-slate-200 dark:border-slate-800 rounded-xl divide-y divide-slate-100 dark:divide-slate-800">
          {domains.length === 0 ? (
            <div className="p-8 text-sm text-slate-500 text-center">
              Currently using application host <span className="font-mono">{window.location.host}</span>.
              Add a custom domain to configure future batches.
            </div>
          ) : (
            domains.map((d) => {
              const count = products.filter((p) => p.domainId === d.id || p.hostname === d.hostname).length;
              return (
                <div key={d.id} className="p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
                  <div>
                    <div className="font-mono font-medium text-sm">{d.hostname}</div>
                    <div className="text-xs text-slate-500 mt-1">
                      Verification: {d.verificationStatus} · HTTPS: {d.httpsStatus || 'pending'} ·{' '}
                      {count} products
                    </div>
                  </div>
                  {d.isDefault ? (
                    <span className="text-xs font-medium text-emerald-700 dark:text-emerald-400">
                      Default for new batches
                    </span>
                  ) : (
                    <button
                      type="button"
                      onClick={() =>
                        adminUser &&
                        setDefaultDomain(d.id, adminUser.uid).then(() => {
                          notify('Default domain updated.', 'success');
                          load();
                        })
                      }
                      className="px-3 py-1.5 rounded-lg border border-slate-300 dark:border-slate-700 text-xs font-medium cursor-pointer"
                    >
                      Set as default
                    </button>
                  )}
                </div>
              );
            })
          )}
        </div>
      </div>
    </AdminLayout>
  );
}

// 6. Audit Logs & Moderation
export function AdminAuditLogsPage() {
  const [logs, setLogs] = useState<AuditLogEntry[]>([]);
  useEffect(() => {
    listAuditLogs().then(setLogs);
  }, []);

  return (
    <AdminLayout title="Audit Logs" breadcrumb="Admin / Audit Logs">
      <div className="bg-white dark:bg-[#111827] border border-slate-200 dark:border-slate-800 rounded-xl overflow-x-auto">
        <table className="w-full text-sm text-left">
          <thead className="border-b border-slate-200 dark:border-slate-800 text-xs text-slate-500">
            <tr>
              <th className="py-3 px-4 font-medium">Timestamp</th>
              <th className="py-3 px-4 font-medium">Actor</th>
              <th className="py-3 px-4 font-medium">Action</th>
              <th className="py-3 px-4 font-medium">Entity</th>
              <th className="py-3 px-4 font-medium">Summary</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
            {logs.length === 0 ? (
              <tr>
                <td colSpan={5} className="py-10 text-center text-slate-500">
                  No audit events logged yet.
                </td>
              </tr>
            ) : (
              logs.map((l, i) => (
                <tr key={l.id ?? i}>
                  <td className="py-3 px-4 text-xs text-slate-500 tabular-nums whitespace-nowrap">
                    {new Date(l.createdAt).toLocaleString()}
                  </td>
                  <td className="py-3 px-4 text-xs capitalize">{l.actorType}</td>
                  <td className="py-3 px-4 font-mono text-xs">{l.action}</td>
                  <td className="py-3 px-4 font-mono text-xs">{l.entityId}</td>
                  <td className="py-3 px-4 text-xs text-slate-700 dark:text-slate-300">{l.summary}</td>
                </tr>
              ))
            )}
          </tbody>
        </table>
      </div>
    </AdminLayout>
  );
}

// 7. Platform Settings + Abuse Reports & Support Tickets
export function AdminSettingsPage() {
  const { adminUser } = useAuth();
  const { notify } = useToast();
  const [settings, setSettings] = useState<PlatformSettings | null>(null);
  const [reports, setReports] = useState<AbuseReport[]>([]);
  const [tickets, setTickets] = useState<SupportTicket[]>([]);

  useEffect(() => {
    Promise.all([getPublicSettings(), listAbuseReports(), listSupportTickets()]).then(
      ([s, r, t]) => {
        setSettings(s);
        setReports(r);
        setTickets(t.tickets);
      }
    );
  }, []);

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!adminUser || !settings) return;
    await savePublicSettings(settings, adminUser.uid);
    notify('Platform settings saved.', 'success');
  };

  return (
    <AdminLayout title="Settings" breadcrumb="Admin / Settings">
      <div className="space-y-8">
        {settings && (
          <form
            onSubmit={handleSave}
            className="max-w-2xl bg-white dark:bg-[#111827] border border-slate-200 dark:border-slate-800 rounded-xl p-6 space-y-4"
          >
            <h2 className="text-sm font-semibold">Support contact & QR defaults</h2>
            <div className="grid sm:grid-cols-2 gap-4">
              <div>
                <label htmlFor="set-email" className="block text-xs text-slate-500 mb-1">
                  Support email
                </label>
                <input
                  id="set-email"
                  type="email"
                  value={settings.supportEmail || ''}
                  onChange={(e) => setSettings({ ...settings, supportEmail: e.target.value })}
                  className="w-full px-3 py-2 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 text-sm"
                />
              </div>
              <div>
                <label htmlFor="set-phone" className="block text-xs text-slate-500 mb-1">
                  Support phone
                </label>
                <input
                  id="set-phone"
                  value={settings.supportPhone || ''}
                  onChange={(e) => setSettings({ ...settings, supportPhone: e.target.value })}
                  className="w-full px-3 py-2 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 text-sm"
                />
              </div>
            </div>
            <div className="grid sm:grid-cols-2 gap-4">
              <div>
                <label htmlFor="set-wa" className="block text-xs text-slate-500 mb-1">
                  WhatsApp number
                </label>
                <input
                  id="set-wa"
                  value={settings.supportWhatsapp || ''}
                  onChange={(e) => setSettings({ ...settings, supportWhatsapp: e.target.value })}
                  className="w-full px-3 py-2 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 text-sm"
                />
              </div>
              <div>
                <label htmlFor="set-ec" className="block text-xs text-slate-500 mb-1">
                  Default QR error correction
                </label>
                <select
                  id="set-ec"
                  value={settings.defaultQrEc || 'M'}
                  onChange={(e) =>
                    setSettings({ ...settings, defaultQrEc: e.target.value as QrErrorCorrection })
                  }
                  className="w-full px-3 py-2 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 text-sm"
                >
                  <option value="L">L (7%)</option>
                  <option value="M">M (15% recommended)</option>
                  <option value="Q">Q (25%)</option>
                  <option value="H">H (30% for logos)</option>
                </select>
              </div>
            </div>
            <button
              type="submit"
              className="px-5 py-2.5 rounded-lg bg-[#2563EB] text-white text-sm font-medium cursor-pointer"
            >
              Save Settings
            </button>
          </form>
        )}

        <div className="grid lg:grid-cols-2 gap-6">
          <div className="bg-white dark:bg-[#111827] border border-slate-200 dark:border-slate-800 rounded-xl p-6">
            <h2 className="text-sm font-semibold mb-4">Abuse reports ({reports.length})</h2>
            {reports.length === 0 ? (
              <p className="text-xs text-slate-500">No abuse reports submitted.</p>
            ) : (
              <div className="space-y-3">
                {reports.map((r) => (
                  <div key={r.id} className="p-3 rounded-lg border border-slate-200 dark:border-slate-800 text-xs space-y-1">
                    <div className="flex justify-between">
                      <Link to={`/admin/products/${r.cardCode}`} className="font-mono font-semibold text-[#2563EB]">
                        {r.cardCode}
                      </Link>
                      <span className="capitalize text-slate-500">{r.status}</span>
                    </div>
                    <div className="font-medium">{r.reason}</div>
                    <p className="text-slate-600 dark:text-slate-400">{r.details}</p>
                    {r.id && r.status !== 'resolved' && (
                      <button
                        type="button"
                        onClick={() =>
                          updateAbuseReportStatus(r.id!, 'resolved').then(() =>
                            setReports((prev) =>
                              prev.map((x) => (x.id === r.id ? { ...x, status: 'resolved' } : x))
                            )
                          )
                        }
                        className="text-[#2563EB] hover:underline pt-1 cursor-pointer"
                      >
                        Mark resolved
                      </button>
                    )}
                  </div>
                ))}
              </div>
            )}
          </div>

          <div className="bg-white dark:bg-[#111827] border border-slate-200 dark:border-slate-800 rounded-xl p-6">
            <div className="flex items-center justify-between mb-4">
              <h2 className="text-sm font-semibold">Support inquiries ({tickets.length})</h2>
              <Link to="/admin/support" className="text-xs font-medium text-[#2563EB] hover:underline">
                Open Support Inbox
              </Link>
            </div>
            {tickets.length === 0 ? (
              <p className="text-xs text-slate-500">No support inquiries logged yet.</p>
            ) : (
              <div className="space-y-3">
                {tickets.slice(0, 5).map((t) => (
                  <div key={t.id} className="p-3 rounded-lg border border-slate-200 dark:border-slate-800 text-xs space-y-1">
                    <div className="flex justify-between">
                      <span className="font-medium">{t.subject}</span>
                      <span className="capitalize text-slate-500">
                        {t.status === 'closed' ? 'Resolved' : 'Open'}
                      </span>
                    </div>
                    <div className="text-slate-500">
                      {t.name} · {t.email} {t.cardCode ? `· ${t.cardCode}` : ''}
                    </div>
                    <p className="text-slate-600 dark:text-slate-400">{t.message}</p>
                    {t.id && t.status !== 'closed' && (
                      <button
                        type="button"
                        onClick={() =>
                          updateSupportTicketStatus(t.id!, 'closed', t.source || 'admin').then(() =>
                            setTickets((prev) =>
                              prev.map((x) => (x.id === t.id ? { ...x, status: 'closed' } : x))
                            )
                          )
                        }
                        className="text-[#2563EB] hover:underline pt-1 cursor-pointer"
                      >
                        Mark resolved
                      </button>
                    )}
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>
      </div>
    </AdminLayout>
  );
}
