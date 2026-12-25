import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import {
  ResponsiveContainer,
  AreaChart,
  Area,
  BarChart,
  Bar,
  XAxis,
  YAxis,
  Tooltip,
  CartesianGrid,
} from 'recharts';
import { AdminLayout } from '../../components/AdminLayout';
import {
  listAuditLogs,
  listBatches,
  listMergedProducts,
  listScanEvents,
  seedDefaultProductTypesIfEmpty,
} from '../../services/waveitApi';
import type { AuditLogEntry, Batch, MergedProduct, ScanEvent } from '../../types/waveit';
import { aggregateScansByDay, countScansInWindow, countScansToday } from '../../utils/analytics';
import { calculateActivationRate } from '../../utils/statusLifecycle';

export function AdminOverviewPage() {
  const [batches, setBatches] = useState<Batch[]>([]);
  const [products, setProducts] = useState<MergedProduct[]>([]);
  const [scans, setScans] = useState<ScanEvent[]>([]);
  const [auditLogs, setAuditLogs] = useState<AuditLogEntry[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  useEffect(() => {
    Promise.all([
      seedDefaultProductTypesIfEmpty().catch(() => 0),
      listBatches(),
      listMergedProducts(),
      listScanEvents(500),
      listAuditLogs(),
    ])
      .then(([, b, p, s, a]) => {
        setBatches(b);
        setProducts(p);
        setScans(s);
        setAuditLogs(a.slice(0, 8));
      })
      .catch(() => setError('Unable to load dashboard metrics. Please refresh.'))
      .finally(() => setLoading(false));
  }, []);

  const totalProducts = products.length;
  const activatedCount = products.filter((p) => p.cardStatus === 'active').length;
  const unactivatedCount = products.filter((p) => p.cardStatus === 'unactivated').length;
  const suspendedCount = products.filter((p) => p.cardStatus === 'suspended').length;
  const retiredCount = products.filter((p) => p.cardStatus === 'retired').length;
  const eligibleCount = totalProducts - retiredCount;
  const activationRate = calculateActivationRate(activatedCount, eligibleCount);
  const totalScans = products.reduce((sum, p) => sum + (p.scanCount || 0), 0);
  const scansToday = countScansToday(scans);
  const scansThisMonth = countScansInWindow(scans, 30);

  const dailySeries = aggregateScansByDay(scans, 14);

  const byTypeMap = new Map<string, number>();
  for (const p of products) {
    const key = p.productTypeName || p.productTypeSlug || 'Other';
    byTypeMap.set(key, (byTypeMap.get(key) ?? 0) + 1);
  }
  const typeDistribution = Array.from(byTypeMap.entries())
    .map(([name, count]) => ({ name, count }))
    .sort((a, b) => b.count - a.count)
    .slice(0, 6);

  const batchPerformance = batches.slice(0, 6).map((b) => {
    const bProducts = products.filter((p) => p.batchId === b.id);
    const active = bProducts.filter((p) => p.cardStatus === 'active').length;
    return {
      name: b.batchName.length > 16 ? `${b.batchName.slice(0, 16)}…` : b.batchName,
      activated: active,
      unactivated: Math.max(0, bProducts.length - active),
    };
  });

  const kpis = [
    { label: 'Total products', value: totalProducts },
    { label: 'Total batches', value: batches.length },
    { label: 'Activated', value: activatedCount },
    { label: 'Unactivated', value: unactivatedCount },
    { label: 'Suspended', value: suspendedCount },
    { label: 'Retired', value: retiredCount },
    { label: 'Total scans', value: totalScans },
    { label: 'Scans today', value: scansToday },
    { label: 'Scans (30 days)', value: scansThisMonth },
    { label: 'Activation rate', value: `${activationRate}%` },
  ];

  return (
    <AdminLayout title="Overview" breadcrumb="WAVEit Admin">
      {error && (
        <div className="mb-6 p-4 rounded-xl bg-red-50 dark:bg-red-950/30 border border-red-200 dark:border-red-900 text-sm text-red-700 dark:text-red-300">
          {error}
        </div>
      )}

      {/* KPI Grid */}
      <section className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-5 gap-4 mb-8">
        {kpis.map((k) => (
          <div
            key={k.label}
            className="bg-white dark:bg-[#111827] border border-slate-200 dark:border-slate-800 rounded-xl p-5"
          >
            <div className="text-xs text-slate-500 dark:text-slate-400 mb-1.5">{k.label}</div>
            {loading ? (
              <div className="h-8 w-16 bg-slate-100 dark:bg-slate-800 rounded animate-pulse" />
            ) : (
              <div className="text-2xl font-bold tabular-nums text-slate-900 dark:text-white">
                {k.value}
              </div>
            )}
          </div>
        ))}
      </section>

      {!loading && totalProducts === 0 && (
        <div className="mb-8 bg-white dark:bg-[#111827] border border-slate-200 dark:border-slate-800 rounded-xl p-10 text-center">
          <h2 className="text-lg font-semibold mb-2">Ready to manufacture your first batch</h2>
          <p className="text-sm text-slate-600 dark:text-slate-400 max-w-md mx-auto mb-5">
            Create a batch of Google Review cards, NFC smart cards, or table stands to generate
            unique permanent QR codes and single-use activation keys.
          </p>
          <Link
            to="/admin/batches/new"
            className="inline-flex items-center justify-center px-5 py-2.5 rounded-lg bg-[#2563EB] text-white text-sm font-medium hover:bg-[#1D4ED8]"
          >
            Generate First Batch
          </Link>
        </div>
      )}

      {/* Charts */}
      <div className="grid lg:grid-cols-12 gap-6 mb-8">
        <div className="lg:col-span-8 bg-white dark:bg-[#111827] border border-slate-200 dark:border-slate-800 rounded-xl p-6">
          <h2 className="text-sm font-semibold mb-1">Daily scan activity (last 14 days)</h2>
          <p className="text-xs text-slate-500 dark:text-slate-400 mb-5">
            Combined QR and NFC redirect events recorded from live traffic.
          </p>
          <div className="h-64">
            <ResponsiveContainer width="100%" height="100%">
              <AreaChart data={dailySeries}>
                <defs>
                  <linearGradient id="waveScanGrad" x1="0" y1="0" x2="0" y2="1">
                    <stop offset="5%" stopColor="#2563EB" stopOpacity={0.22} />
                    <stop offset="95%" stopColor="#2563EB" stopOpacity={0} />
                  </linearGradient>
                </defs>
                <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" vertical={false} />
                <XAxis dataKey="label" tick={{ fontSize: 11, fill: '#64748b' }} axisLine={false} tickLine={false} />
                <YAxis allowDecimals={false} tick={{ fontSize: 11, fill: '#64748b' }} axisLine={false} tickLine={false} />
                <Tooltip />
                <Area type="monotone" dataKey="scans" stroke="#2563EB" strokeWidth={2} fill="url(#waveScanGrad)" />
              </AreaChart>
            </ResponsiveContainer>
          </div>
        </div>

        <div className="lg:col-span-4 bg-white dark:bg-[#111827] border border-slate-200 dark:border-slate-800 rounded-xl p-6">
          <h2 className="text-sm font-semibold mb-1">Product type distribution</h2>
          <p className="text-xs text-slate-500 dark:text-slate-400 mb-5">
            Generated units by category.
          </p>
          {typeDistribution.length === 0 ? (
            <div className="h-64 flex items-center justify-center text-sm text-slate-400">
              No products yet
            </div>
          ) : (
            <div className="h-64">
              <ResponsiveContainer width="100%" height="100%">
                <BarChart data={typeDistribution} layout="vertical" margin={{ left: 10 }}>
                  <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" horizontal={false} />
                  <XAxis type="number" allowDecimals={false} tick={{ fontSize: 11, fill: '#64748b' }} />
                  <YAxis type="category" dataKey="name" width={105} tick={{ fontSize: 11, fill: '#64748b' }} />
                  <Tooltip />
                  <Bar dataKey="count" fill="#0F172A" radius={[0, 4, 4, 0]} />
                </BarChart>
              </ResponsiveContainer>
            </div>
          )}
        </div>
      </div>

      <div className="grid lg:grid-cols-12 gap-6">
        {/* Batch Activation Performance */}
        <div className="lg:col-span-6 bg-white dark:bg-[#111827] border border-slate-200 dark:border-slate-800 rounded-xl p-6">
          <div className="flex items-center justify-between mb-5">
            <h2 className="text-sm font-semibold">Batch activation performance</h2>
            <Link to="/admin/batches" className="text-xs font-medium text-[#2563EB] hover:underline">
              View all batches
            </Link>
          </div>
          {batchPerformance.length === 0 ? (
            <p className="text-sm text-slate-500 py-10 text-center">No batches generated yet.</p>
          ) : (
            <div className="h-56">
              <ResponsiveContainer width="100%" height="100%">
                <BarChart data={batchPerformance}>
                  <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" vertical={false} />
                  <XAxis dataKey="name" tick={{ fontSize: 11, fill: '#64748b' }} axisLine={false} tickLine={false} />
                  <YAxis allowDecimals={false} tick={{ fontSize: 11, fill: '#64748b' }} axisLine={false} tickLine={false} />
                  <Tooltip />
                  <Bar dataKey="activated" stackId="a" fill="#2563EB" name="Activated" />
                  <Bar dataKey="unactivated" stackId="a" fill="#cbd5e1" name="Unactivated" />
                </BarChart>
              </ResponsiveContainer>
            </div>
          )}
        </div>

        {/* Recent Activity */}
        <div className="lg:col-span-6 bg-white dark:bg-[#111827] border border-slate-200 dark:border-slate-800 rounded-xl p-6">
          <div className="flex items-center justify-between mb-4">
            <h2 className="text-sm font-semibold">Recent activity</h2>
            <Link to="/admin/audit-logs" className="text-xs font-medium text-[#2563EB] hover:underline">
              Audit logs
            </Link>
          </div>
          {auditLogs.length === 0 ? (
            <p className="text-sm text-slate-500 py-10 text-center">No activity recorded yet.</p>
          ) : (
            <div className="divide-y divide-slate-100 dark:divide-slate-800">
              {auditLogs.map((log, i) => (
                <div key={log.id ?? i} className="py-3 flex items-start justify-between gap-4 text-sm">
                  <div className="min-w-0">
                    <div className="text-slate-800 dark:text-slate-200 truncate">{log.summary}</div>
                    <div className="text-xs text-slate-500 mt-0.5">
                      {log.actorType} · {log.action}
                    </div>
                  </div>
                  <span className="text-xs text-slate-400 tabular-nums shrink-0">
                    {new Date(log.createdAt).toLocaleDateString()}
                  </span>
                </div>
              ))}
            </div>
          )}
        </div>
      </div>
    </AdminLayout>
  );
}
