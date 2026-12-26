import React, { useEffect, useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import { Copy, Download, ExternalLink, KeyRound, RotateCcw } from 'lucide-react';
import { AdminLayout } from '../../components/AdminLayout';
import { QrPreview } from '../../components/QrPreview';
import { StatusText } from '../../components/StatusText';
import { ConfirmDialog } from '../../components/ConfirmDialog';
import { useAuth } from '../../components/AuthContext';
import { useToast } from '../../components/ToastContext';
import {
  adminChangeCardStatus,
  adminReplaceActivationKey,
  adminResetCustomerAccess,
  adminUpdateNfcStatus,
  adminUpdateProductDestination,
  getMergedProduct,
  listAuditLogs,
  listDestinationHistory,
  listMergedProducts,
  subscribeDestinationHistoryForCard,
  subscribePublicRedirect,
} from '../../services/waveitApi';
import type {
  AuditLogEntry,
  DestinationHistoryEntry,
  MergedProduct,
  NfcStatus,
} from '../../types/waveit';
import { buildPermanentUrl } from '../../utils/codes';
import { downloadCsv } from '../../utils/csvExport';
import { downloadQrPng, downloadQrSvg } from '../../utils/qrEngine';
import { formatNfcStatusLabel } from '../../utils/statusLifecycle';
import { isSafeDisplayHref, validateDestinationUrl } from '../../utils/urlValidator';

export function AdminProductsPage() {
  const [products, setProducts] = useState<MergedProduct[]>([]);
  const [loading, setLoading] = useState(true);
  const [search, setSearch] = useState('');
  const [statusFilter, setStatusFilter] = useState('all');
  const [typeFilter, setTypeFilter] = useState('all');
  const [sortBy, setSortBy] = useState<'created' | 'scans' | 'activated'>('created');
  const [page, setPage] = useState(1);
  const perPage = 25;

  useEffect(() => {
    const fetchProducts = () => {
      listMergedProducts()
        .then(setProducts)
        .finally(() => setLoading(false));
    };
    fetchProducts();
    const onVisible = () => {
      if (document.visibilityState === 'visible') fetchProducts();
    };
    window.addEventListener('focus', onVisible);
    document.addEventListener('visibilitychange', onVisible);
    return () => {
      window.removeEventListener('focus', onVisible);
      document.removeEventListener('visibilitychange', onVisible);
    };
  }, []);

  const types = Array.from(new Set(products.map((p) => p.productTypeName || p.productTypeSlug)));

  const filtered = products
    .filter((p) => {
      const q = search.toLowerCase();
      const matchSearch =
        !q ||
        p.cardCode.toLowerCase().includes(q) ||
        (p.customerName || '').toLowerCase().includes(q) ||
        (p.batchName || '').toLowerCase().includes(q);
      const matchStatus = statusFilter === 'all' || p.cardStatus === statusFilter;
      const matchType =
        typeFilter === 'all' || (p.productTypeName || p.productTypeSlug) === typeFilter;
      return matchSearch && matchStatus && matchType;
    })
    .sort((a, b) => {
      if (sortBy === 'scans') return b.scanCount - a.scanCount;
      if (sortBy === 'activated') return (b.activatedAt || '').localeCompare(a.activatedAt || '');
      return b.createdAt.localeCompare(a.createdAt);
    });

  const totalPages = Math.max(1, Math.ceil(filtered.length / perPage));
  const pageItems = filtered.slice((page - 1) * perPage, page * perPage);

  const exportCsv = () => {
    downloadCsv(
      'waveit-products.csv',
      ['Card ID', 'Product Type', 'Batch', 'Customer', 'Status', 'Destination URL', 'Scans', 'Created'],
      filtered.map((p) => [
        p.cardCode,
        p.productTypeName || p.productTypeSlug,
        p.batchName || p.batchId,
        p.customerName || '',
        p.cardStatus,
        p.destinationUrl,
        p.scanCount,
        p.createdAt,
      ])
    );
  };

  return (
    <AdminLayout title="All Products" breadcrumb="Admin / Products">
      <div className="flex flex-wrap items-center justify-between gap-3 mb-5">
        <div className="flex flex-wrap items-center gap-2.5">
          <input
            type="search"
            aria-label="Search products"
            value={search}
            onChange={(e) => {
              setSearch(e.target.value);
              setPage(1);
            }}
            placeholder="Search ID, customer, batch..."
            className="w-60 px-3 py-2 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-[#111827] text-sm"
          />
          <select
            aria-label="Filter status"
            value={statusFilter}
            onChange={(e) => {
              setStatusFilter(e.target.value);
              setPage(1);
            }}
            className="px-3 py-2 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-[#111827] text-sm"
          >
            <option value="all">All statuses</option>
            <option value="unactivated">Unactivated</option>
            <option value="active">Active</option>
            <option value="suspended">Suspended</option>
            <option value="retired">Retired</option>
          </select>
          <select
            aria-label="Filter type"
            value={typeFilter}
            onChange={(e) => {
              setTypeFilter(e.target.value);
              setPage(1);
            }}
            className="px-3 py-2 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-[#111827] text-sm"
          >
            <option value="all">All types</option>
            {types.map((t) => (
              <option key={t} value={t}>
                {t}
              </option>
            ))}
          </select>
          <select
            aria-label="Sort products"
            value={sortBy}
            onChange={(e) => setSortBy(e.target.value as 'created' | 'scans' | 'activated')}
            className="px-3 py-2 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-[#111827] text-sm"
          >
            <option value="created">Newest created</option>
            <option value="scans">Most scans</option>
            <option value="activated">Recently activated</option>
          </select>
        </div>

        <button
          type="button"
          onClick={exportCsv}
          className="px-3.5 py-2 rounded-lg border border-slate-300 dark:border-slate-700 text-xs font-medium hover:bg-slate-50 dark:hover:bg-slate-800 cursor-pointer"
        >
          Export CSV
        </button>
      </div>

      <div className="bg-white dark:bg-[#111827] border border-slate-200 dark:border-slate-800 rounded-xl overflow-x-auto">
        <table className="w-full text-sm text-left">
          <thead className="border-b border-slate-200 dark:border-slate-800 text-xs text-slate-500">
            <tr>
              <th className="py-3 px-4 font-medium">Card ID</th>
              <th className="py-3 px-4 font-medium">Product type</th>
              <th className="py-3 px-4 font-medium">Batch</th>
              <th className="py-3 px-4 font-medium">Customer</th>
              <th className="py-3 px-4 font-medium">Status</th>
              <th className="py-3 px-4 font-medium">Destination</th>
              <th className="py-3 px-4 font-medium text-right">Scans</th>
              <th className="py-3 px-4 font-medium text-right">Action</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
            {loading ? (
              <tr>
                <td colSpan={8} className="py-10 text-center text-slate-400">
                  Loading products...
                </td>
              </tr>
            ) : pageItems.length === 0 ? (
              <tr>
                <td colSpan={8} className="py-12 text-center text-slate-500">
                  No products match the current filters.
                </td>
              </tr>
            ) : (
              pageItems.map((p) => (
                <tr key={p.cardCode} className="hover:bg-slate-50/70 dark:hover:bg-slate-800/40">
                  <td className="py-3 px-4 font-mono font-medium whitespace-nowrap">{p.cardCode}</td>
                  <td className="py-3 px-4 text-xs text-slate-600 dark:text-slate-300 whitespace-nowrap">
                    {p.productTypeName || p.productTypeSlug}
                  </td>
                  <td className="py-3 px-4 text-xs text-slate-500 whitespace-nowrap">
                    {p.batchName || p.batchId}
                  </td>
                  <td className="py-3 px-4 text-xs text-slate-600 dark:text-slate-300">
                    {p.customerName || '—'}
                  </td>
                  <td className="py-3 px-4">
                    <StatusText status={p.cardStatus} />
                  </td>
                  <td className="py-3 px-4 text-xs text-slate-500 max-w-[220px] truncate">
                    {p.destinationUrl || '—'}
                  </td>
                  <td className="py-3 px-4 text-right tabular-nums">{p.scanCount}</td>
                  <td className="py-3 px-4 text-right">
                    <Link
                      to={`/admin/products/${p.cardCode}`}
                      className="text-xs font-medium text-[#2563EB] hover:underline whitespace-nowrap"
                    >
                      Details →
                    </Link>
                  </td>
                </tr>
              ))
            )}
          </tbody>
        </table>
      </div>

      {totalPages > 1 && (
        <div className="flex items-center justify-between mt-4 text-xs text-slate-500">
          <span>
            Page {page} of {totalPages} ({filtered.length} products)
          </span>
          <div className="flex gap-2">
            <button
              type="button"
              disabled={page <= 1}
              onClick={() => setPage((p) => p - 1)}
              className="px-3 py-1.5 rounded border border-slate-300 dark:border-slate-700 disabled:opacity-40 cursor-pointer"
            >
              Previous
            </button>
            <button
              type="button"
              disabled={page >= totalPages}
              onClick={() => setPage((p) => p + 1)}
              className="px-3 py-1.5 rounded border border-slate-300 dark:border-slate-700 disabled:opacity-40 cursor-pointer"
            >
              Next
            </button>
          </div>
        </div>
      )}
    </AdminLayout>
  );
}

export function AdminProductDetailPage() {
  const { id } = useParams<{ id: string }>();
  const { adminUser } = useAuth();
  const { notify } = useToast();

  const [product, setProduct] = useState<MergedProduct | null>(null);
  const [history, setHistory] = useState<DestinationHistoryEntry[]>([]);
  const [audit, setAudit] = useState<AuditLogEntry[]>([]);
  const [loading, setLoading] = useState(true);

  const [destInput, setDestInput] = useState('');
  const [issuedKey, setIssuedKey] = useState<string | null>(null);
  const [confirmAction, setConfirmAction] = useState<
    null | 'suspend' | 'reactivate' | 'retire' | 'replace-key' | 'reset-access'
  >(null);
  const [busy, setBusy] = useState(false);

  const loadAll = async () => {
    if (!id) return;
    setLoading(true);
    try {
      const p = await getMergedProduct(id);
      setProduct(p);
      setDestInput(p?.destinationUrl || '');
      const [hist, logs] = await Promise.all([
        listDestinationHistory(id, p?.historyChannelId),
        listAuditLogs(id),
      ]);
      setHistory(hist);
      setAudit(logs);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadAll();
  }, [id]);

  // Live subscription to scanCount, lastScannedAt, destinationUrl, and cardStatus
  const liveCardCode = product?.cardCode ?? null;
  const liveHistoryChannelId = product?.historyChannelId;
  useEffect(() => {
    if (!liveCardCode) return;
    const unsubRedirect = subscribePublicRedirect(liveCardCode, (fresh) => {
      if (!fresh) return;
      setProduct((prev) => {
        if (!prev || prev.cardCode !== fresh.cardCode) return prev;
        return {
          ...prev,
          cardStatus: fresh.cardStatus,
          destinationUrl: fresh.destinationUrl,
          destinationType: fresh.destinationType,
          scanCount: fresh.scanCount,
          lastScannedAt: fresh.lastScannedAt,
          activatedAt: fresh.activatedAt,
          lastDestinationUpdateAt: fresh.lastDestinationUpdateAt,
          suspendedAt: fresh.suspendedAt,
          retiredAt: fresh.retiredAt,
          updatedAt: fresh.updatedAt,
        };
      });
    });

    const unsubHistory = subscribeDestinationHistoryForCard(
      liveCardCode,
      liveHistoryChannelId,
      setHistory
    );

    return () => {
      unsubRedirect();
      unsubHistory();
    };
  }, [liveCardCode, liveHistoryChannelId]);

  if (loading) {
    return (
      <AdminLayout title="Product Details" breadcrumb="Admin / Products">
        <p className="text-sm text-slate-500">Loading product...</p>
      </AdminLayout>
    );
  }
  if (!product) {
    return (
      <AdminLayout title="Product Not Found" breadcrumb="Admin / Products">
        <p className="text-sm text-slate-600">Product could not be found.</p>
      </AdminLayout>
    );
  }

  const safeDest = isSafeDisplayHref(product.destinationUrl);
  const liveResolverUrl =
    product.domainId && product.permanentUrl
      ? product.permanentUrl
      : buildPermanentUrl(
          window.location.host,
          window.location.protocol === 'https:' ? 'https' : 'http',
          product.cardCode
        );

  const copyText = async (txt: string, label: string) => {
    try {
      await navigator.clipboard.writeText(txt);
      notify(`${label} copied.`, 'success');
    } catch {
      notify('Could not copy automatically.', 'error');
    }
  };

  const handleSaveDestination = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!adminUser) return;
    const check = validateDestinationUrl(destInput, { cardCode: product.cardCode });
    if (!check.valid) {
      notify(check.error || 'Invalid destination URL.', 'error');
      return;
    }
    try {
      await adminUpdateProductDestination(
        product.cardCode,
        product.destinationUrl,
        check.normalizedUrl,
        adminUser.uid
      );
      setDestInput(check.normalizedUrl);
      notify('Destination updated.', 'success');
      await loadAll();
    } catch (err) {
      notify(err instanceof Error ? err.message : 'Invalid destination URL.', 'error');
    }
  };

  const handleNfcChange = async (status: NfcStatus) => {
    if (!adminUser) return;
    await adminUpdateNfcStatus(product.cardCode, status, adminUser.uid);
    setProduct({ ...product, nfcStatus: status });
    notify(`NFC status set to ${formatNfcStatusLabel(status)}.`, 'success');
  };

  const executeConfirmedAction = async () => {
    if (!adminUser || !confirmAction) return;
    setBusy(true);
    try {
      if (confirmAction === 'suspend') {
        await adminChangeCardStatus(product.cardCode, 'suspended', adminUser.uid);
        notify('Product suspended.', 'info');
      } else if (confirmAction === 'reactivate') {
        await adminChangeCardStatus(product.cardCode, 'active', adminUser.uid);
        notify('Product reactivated.', 'success');
      } else if (confirmAction === 'retire') {
        await adminChangeCardStatus(product.cardCode, 'retired', adminUser.uid);
        notify('Product retired permanently.', 'info');
      } else if (confirmAction === 'replace-key') {
        const res = await adminReplaceActivationKey(product.cardCode, product.batchId, adminUser.uid);
        setIssuedKey(res.activationKey);
        notify('Activation key replaced. Save the new key now.', 'success');
      } else if (confirmAction === 'reset-access') {
        const res = await adminResetCustomerAccess(product.cardCode, product.batchId, adminUser.uid);
        setIssuedKey(res.activationKey);
        notify('Product reset to unactivated with a new activation key.', 'success');
      }
      setConfirmAction(null);
      await loadAll();
    } catch {
      notify('Action failed. Please try again.', 'error');
    } finally {
      setBusy(false);
    }
  };

  const nfcSupported = typeof window !== 'undefined' && 'NDEFReader' in window;

  return (
    <AdminLayout
      title={product.cardCode}
      breadcrumb={`Admin / Products / ${product.cardCode}`}
      actions={
        <div className="flex items-center gap-2">
          <StatusText status={product.cardStatus} />
        </div>
      }
    >
      {issuedKey && (
        <div className="mb-6 p-5 rounded-xl bg-blue-50 dark:bg-blue-950/30 border border-blue-200 dark:border-blue-800 space-y-2">
          <div className="text-sm font-semibold text-blue-900 dark:text-blue-200">
            One-time newly issued activation key (copy now)
          </div>
          <div className="flex items-center gap-3">
            <code className="text-lg font-mono font-semibold text-[#2563EB] dark:text-blue-300">
              {issuedKey}
            </code>
            <button
              type="button"
              onClick={() => copyText(issuedKey, 'New activation key')}
              className="px-3 py-1.5 rounded border border-blue-300 text-xs font-medium text-blue-900 dark:text-blue-200 cursor-pointer"
            >
              Copy Key
            </button>
          </div>
          <p className="text-xs text-blue-800/80 dark:text-blue-300/80">
            Only a cryptographic hash is stored after you leave this screen.
          </p>
        </div>
      )}

      <div className="grid lg:grid-cols-12 gap-6 mb-6">
        {/* Left: QR + NFC */}
        <div className="lg:col-span-4 space-y-6">
          <div className="bg-white dark:bg-[#111827] border border-slate-200 dark:border-slate-800 rounded-xl p-6 flex flex-col items-center text-center">
            <QrPreview value={liveResolverUrl} size={180} />
            <div className="mt-4 font-mono text-xs text-slate-600 dark:text-slate-400 break-all">
              {liveResolverUrl}
            </div>
            <div className="flex flex-wrap justify-center gap-2 mt-4 w-full">
              <button
                type="button"
                onClick={() => downloadQrPng(product.cardCode, liveResolverUrl)}
                className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg border border-slate-300 dark:border-slate-700 text-xs font-medium cursor-pointer"
              >
                <Download className="w-3.5 h-3.5" aria-hidden="true" />
                PNG
              </button>
              <button
                type="button"
                onClick={() => downloadQrSvg(product.cardCode, liveResolverUrl)}
                className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg border border-slate-300 dark:border-slate-700 text-xs font-medium cursor-pointer"
              >
                <Download className="w-3.5 h-3.5" aria-hidden="true" />
                SVG
              </button>
              <button
                type="button"
                onClick={() => copyText(liveResolverUrl, 'Permanent URL')}
                className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg border border-slate-300 dark:border-slate-700 text-xs font-medium cursor-pointer"
              >
                <Copy className="w-3.5 h-3.5" aria-hidden="true" />
                Copy URL
              </button>
              <a
                href={`/c/${product.cardCode}`}
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg border border-[#2563EB]/30 text-[#2563EB] dark:text-blue-400 text-xs font-medium hover:bg-blue-50 dark:hover:bg-blue-950/30"
              >
                <ExternalLink className="w-3.5 h-3.5" aria-hidden="true" />
                Test Redirect
              </a>
            </div>
          </div>

          <div className="bg-white dark:bg-[#111827] border border-slate-200 dark:border-slate-800 rounded-xl p-6 space-y-4">
            <h2 className="text-sm font-semibold">NFC Programming (NTAG213/215/216)</h2>
            <div>
              <label htmlFor="nfc-status" className="block text-xs text-slate-500 mb-1">
                Manufacturing status
              </label>
              <select
                id="nfc-status"
                value={product.nfcStatus}
                onChange={(e) => handleNfcChange(e.target.value as NfcStatus)}
                className="w-full px-3 py-2 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 text-sm"
              >
                <option value="not_programmed">Not programmed</option>
                <option value="programmed">Programmed</option>
                <option value="tested">Tested</option>
                <option value="locked">Locked</option>
              </select>
            </div>
            <button
              type="button"
              onClick={() => copyText(liveResolverUrl, 'NFC NDEF URI')}
              className="w-full py-2 rounded-lg border border-slate-300 dark:border-slate-700 text-xs font-medium hover:bg-slate-50 dark:hover:bg-slate-800 cursor-pointer"
            >
              Copy NFC URL
            </button>
            <p className="text-xs text-slate-500 leading-relaxed">
              {nfcSupported
                ? 'Write the permanent URL as an NDEF URI record to the chip.'
                : 'Manual setup: copy the permanent URL above and write it as an NDEF URI record using a compatible NFC writing app (such as NFC Tools).'}
            </p>
          </div>
        </div>

        {/* Right: Controls & Metadata */}
        <div className="lg:col-span-8 space-y-6">
          <div className="bg-white dark:bg-[#111827] border border-slate-200 dark:border-slate-800 rounded-xl p-6 grid sm:grid-cols-2 lg:grid-cols-4 gap-4 text-sm">
            <div>
              <div className="text-xs text-slate-500">Product type</div>
              <div className="font-medium mt-0.5">{product.productTypeName}</div>
            </div>
            <div>
              <div className="text-xs text-slate-500">Batch</div>
              <Link
                to={`/admin/batches/${product.batchId}`}
                className="font-medium text-[#2563EB] hover:underline mt-0.5 inline-block"
              >
                {product.batchName || product.batchId}
              </Link>
            </div>
            <div>
              <div className="text-xs text-slate-500">Customer</div>
              <div className="font-medium mt-0.5">
                {product.customerName ? (
                  product.customerId ? (
                    <Link
                      to={`/admin/customers/${product.customerId}`}
                      className="text-[#2563EB] hover:underline"
                    >
                      {product.customerName}
                    </Link>
                  ) : (
                    product.customerName
                  )
                ) : (
                  <span className="text-slate-400">Registered on activation</span>
                )}
              </div>
            </div>
            <div>
              <div className="text-xs text-slate-500">Total scans</div>
              <div className="font-bold tabular-nums text-lg mt-0.5">{product.scanCount}</div>
              {product.lastScannedAt && (
                <div className="text-[11px] text-slate-500 mt-0.5">
                  Last scan: {new Date(product.lastScannedAt).toLocaleString()}
                </div>
              )}
            </div>
          </div>

          <form
            onSubmit={handleSaveDestination}
            className="bg-white dark:bg-[#111827] border border-slate-200 dark:border-slate-800 rounded-xl p-6 space-y-4"
          >
            <div className="flex items-center justify-between">
              <h2 className="text-sm font-semibold">Destination URL</h2>
              {safeDest && (
                <a
                  href={safeDest}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex items-center gap-1 text-xs text-[#2563EB] hover:underline"
                >
                  Open live <ExternalLink className="w-3 h-3" aria-hidden="true" />
                </a>
              )}
            </div>
            <div className="flex flex-col sm:flex-row gap-2.5">
              <input
                type="text"
                inputMode="url"
                aria-label="Destination URL"
                value={destInput}
                onChange={(e) => setDestInput(e.target.value)}
                placeholder="https://example.com"
                className="flex-1 px-3.5 py-2.5 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 text-sm"
              />
              <button
                type="submit"
                className="px-4 py-2.5 rounded-lg bg-[#2563EB] text-white text-sm font-medium hover:bg-[#1D4ED8] cursor-pointer whitespace-nowrap"
              >
                Save URL
              </button>
            </div>
            {product.cardStatus !== 'active' && (
              <p className="text-xs text-amber-700 dark:text-amber-300">
                This product is currently <strong>{product.cardStatus}</strong>. Public QR scans
                will only redirect to this URL while the product status is <strong>active</strong>.
              </p>
            )}
          </form>

          <div className="bg-white dark:bg-[#111827] border border-slate-200 dark:border-slate-800 rounded-xl p-6 space-y-3">
            <h2 className="text-sm font-semibold">Lifecycle & security actions</h2>
            <div className="flex flex-wrap gap-2.5">
              {product.cardStatus === 'active' && (
                <button
                  type="button"
                  onClick={() => setConfirmAction('suspend')}
                  className="px-3.5 py-2 rounded-lg border border-amber-300 text-amber-800 dark:text-amber-300 text-xs font-medium hover:bg-amber-50 dark:hover:bg-amber-950/30 cursor-pointer"
                >
                  Suspend product
                </button>
              )}
              {product.cardStatus === 'suspended' && (
                <button
                  type="button"
                  onClick={() => setConfirmAction('reactivate')}
                  className="px-3.5 py-2 rounded-lg border border-emerald-300 text-emerald-800 dark:text-emerald-300 text-xs font-medium hover:bg-emerald-50 dark:hover:bg-emerald-950/30 cursor-pointer"
                >
                  Reactivate product
                </button>
              )}
              {product.cardStatus === 'unactivated' && (
                <button
                  type="button"
                  onClick={() => setConfirmAction('replace-key')}
                  className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg border border-slate-300 dark:border-slate-700 text-xs font-medium cursor-pointer"
                >
                  <KeyRound className="w-3.5 h-3.5" aria-hidden="true" />
                  Replace activation key
                </button>
              )}
              {product.cardStatus !== 'retired' && (
                <>
                  <button
                    type="button"
                    onClick={() => setConfirmAction('reset-access')}
                    className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg border border-slate-300 dark:border-slate-700 text-xs font-medium cursor-pointer"
                  >
                    <RotateCcw className="w-3.5 h-3.5" aria-hidden="true" />
                    Reset customer access
                  </button>
                  <button
                    type="button"
                    onClick={() => setConfirmAction('retire')}
                    className="px-3.5 py-2 rounded-lg border border-red-300 text-red-700 dark:text-red-400 text-xs font-medium hover:bg-red-50 dark:hover:bg-red-950/30 cursor-pointer"
                  >
                    Retire product
                  </button>
                </>
              )}
            </div>
          </div>

          <div className="grid md:grid-cols-2 gap-6">
            <div className="bg-white dark:bg-[#111827] border border-slate-200 dark:border-slate-800 rounded-xl p-5">
              <h2 className="text-sm font-semibold mb-3">Destination history</h2>
              {history.length === 0 ? (
                <p className="text-xs text-slate-500">No changes yet.</p>
              ) : (
                <div className="space-y-3 text-xs">
                  {history.map((h, i) => (
                    <div key={h.id ?? i} className="pb-2.5 border-b border-slate-100 dark:border-slate-800 space-y-0.5">
                      <div className="text-slate-400 tabular-nums">
                        {new Date(h.changedAt).toLocaleString()} · {h.changedByType}
                        {h.actionType === 'profile_switched' && h.profileLabel
                          ? ` · Profile: ${h.profileLabel}`
                          : h.actionType === 'card_activated'
                          ? ' · Activated'
                          : h.profileLabel
                          ? ` · ${h.profileLabel}`
                          : ''}
                      </div>
                      <div className="text-slate-800 dark:text-slate-200 break-all">
                        {h.newDestination ||
                          (h.profileLabel ? `Smart Card: ${h.profileLabel}` : '—')}
                      </div>
                      {h.previousDestination && (
                        <div className="text-[11px] text-slate-400 break-all">
                          Previous: {h.previousDestination}
                        </div>
                      )}
                    </div>
                  ))}
                </div>
              )}
            </div>

            <div className="bg-white dark:bg-[#111827] border border-slate-200 dark:border-slate-800 rounded-xl p-5">
              <h2 className="text-sm font-semibold mb-3">Audit history</h2>
              {audit.length === 0 ? (
                <p className="text-xs text-slate-500">No events logged yet.</p>
              ) : (
                <div className="space-y-3 text-xs">
                  {audit.map((a, i) => (
                    <div key={a.id ?? i} className="pb-2 border-b border-slate-100 dark:border-slate-800">
                      <div className="text-slate-400 tabular-nums">
                        {new Date(a.createdAt).toLocaleString()} · {a.action}
                      </div>
                      <div className="text-slate-800 dark:text-slate-200 mt-0.5">{a.summary}</div>
                    </div>
                  ))}
                </div>
              )}
            </div>
          </div>
        </div>
      </div>

      <ConfirmDialog
        open={confirmAction !== null}
        danger={confirmAction === 'retire' || confirmAction === 'reset-access'}
        busy={busy}
        title={
          confirmAction === 'suspend'
            ? 'Suspend product?'
            : confirmAction === 'reactivate'
            ? 'Reactivate product?'
            : confirmAction === 'retire'
            ? 'Retire product permanently?'
            : confirmAction === 'replace-key'
            ? 'Replace unused activation key?'
            : 'Reset customer access?'
        }
        description={
          confirmAction === 'suspend'
            ? 'Public scans will stop redirecting until this product is reactivated.'
            : confirmAction === 'reactivate'
            ? 'Public scans will resume redirecting to the saved destination URL.'
            : confirmAction === 'retire'
            ? 'Retired products are archived and their public ID cannot be reassigned.'
            : confirmAction === 'replace-key'
            ? 'Previous unused activation keys for this card will be revoked immediately.'
            : 'This revokes owner credentials, clears the destination, sets the product back to unactivated, and issues a fresh activation key.'
        }
        confirmLabel="Confirm"
        onConfirm={executeConfirmedAction}
        onCancel={() => setConfirmAction(null)}
      />
    </AdminLayout>
  );
}
