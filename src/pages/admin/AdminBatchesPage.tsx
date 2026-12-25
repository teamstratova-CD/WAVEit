import React, { useEffect, useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import { Download, FileSpreadsheet, FileText, Archive, CheckCircle2, AlertTriangle } from 'lucide-react';
import { AdminLayout } from '../../components/AdminLayout';
import { StatusText } from '../../components/StatusText';
import { ConfirmDialog } from '../../components/ConfirmDialog';
import { useAuth } from '../../components/AuthContext';
import { useToast } from '../../components/ToastContext';
import {
  createBatchWithProducts,
  DEFAULT_PRODUCT_TYPES,
  getBatch,
  listBatches,
  listDomains,
  listMergedProducts,
  listProductTypes,
  updateBatchMeta,
} from '../../services/waveitApi';
import type { Batch, DomainConfig, GeneratedKeyPair, MergedProduct, ProductType } from '../../types/waveit';
import { calculateActivationRate, formatNfcStatusLabel } from '../../utils/statusLifecycle';
import { downloadCsv } from '../../utils/csvExport';
import {
  downloadActivationKeyInsertsPdf,
  downloadBatchQrGridPdf,
  downloadPrintableQrSheetPdf,
  SHEET_PRESETS,
  type PrintableSheetOptions,
} from '../../utils/qrEngine';
import { generateActionId } from '../../utils/codes';

export function AdminBatchesPage() {
  const [batches, setBatches] = useState<Batch[]>([]);
  const [products, setProducts] = useState<MergedProduct[]>([]);
  const [loading, setLoading] = useState(true);
  const [search, setSearch] = useState('');

  useEffect(() => {
    Promise.all([listBatches(), listMergedProducts()])
      .then(([b, p]) => {
        setBatches(b);
        setProducts(p);
      })
      .finally(() => setLoading(false));
  }, []);

  const filtered = batches.filter(
    (b) =>
      b.batchName.toLowerCase().includes(search.toLowerCase()) ||
      b.batchCode.toLowerCase().includes(search.toLowerCase())
  );

  return (
    <AdminLayout title="Batches" breadcrumb="Admin / Batches">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 mb-6">
        <input
          type="search"
          aria-label="Search batches"
          value={search}
          onChange={(e) => setSearch(e.target.value)}
          placeholder="Search by batch name or code..."
          className="w-full sm:w-80 px-3.5 py-2 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-[#111827] text-sm"
        />
        <Link
          to="/admin/batches/new"
          className="inline-flex items-center justify-center px-4 py-2 rounded-lg bg-[#2563EB] text-white text-sm font-medium hover:bg-[#1D4ED8] whitespace-nowrap"
        >
          Create New Batch
        </Link>
      </div>

      <div className="bg-white dark:bg-[#111827] border border-slate-200 dark:border-slate-800 rounded-xl overflow-x-auto">
        <table className="w-full text-sm text-left">
          <thead className="border-b border-slate-200 dark:border-slate-800 text-xs text-slate-500 dark:text-slate-400">
            <tr>
              <th className="py-3 px-4 font-medium">Batch</th>
              <th className="py-3 px-4 font-medium">Product type</th>
              <th className="py-3 px-4 font-medium text-right">Qty</th>
              <th className="py-3 px-4 font-medium text-right">Activated</th>
              <th className="py-3 px-4 font-medium text-right">Rate</th>
              <th className="py-3 px-4 font-medium">Status</th>
              <th className="py-3 px-4 font-medium">Created</th>
              <th className="py-3 px-4 font-medium text-right">Action</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
            {loading ? (
              <tr>
                <td colSpan={8} className="py-10 text-center text-slate-400">
                  Loading batches...
                </td>
              </tr>
            ) : filtered.length === 0 ? (
              <tr>
                <td colSpan={8} className="py-12 text-center text-slate-500">
                  No batches found.{' '}
                  <Link to="/admin/batches/new" className="text-[#2563EB] hover:underline">
                    Generate your first batch
                  </Link>
                  .
                </td>
              </tr>
            ) : (
              filtered.map((b) => {
                const bp = products.filter((p) => p.batchId === b.id);
                const active = bp.filter((p) => p.cardStatus === 'active').length;
                const rate = calculateActivationRate(active, bp.length);
                return (
                  <tr key={b.id} className="hover:bg-slate-50/70 dark:hover:bg-slate-800/40">
                    <td className="py-3 px-4">
                      <Link
                        to={`/admin/batches/${b.id}`}
                        className="font-medium text-slate-900 dark:text-white hover:text-[#2563EB]"
                      >
                        {b.batchName}
                      </Link>
                      <div className="text-xs font-mono text-slate-500">{b.batchCode}</div>
                    </td>
                    <td className="py-3 px-4 text-slate-600 dark:text-slate-300">
                      {b.productTypeName || b.productTypeSlug}
                    </td>
                    <td className="py-3 px-4 text-right tabular-nums">{b.generatedQuantity}</td>
                    <td className="py-3 px-4 text-right tabular-nums">{active}</td>
                    <td className="py-3 px-4 text-right tabular-nums">{rate}%</td>
                    <td className="py-3 px-4 text-xs text-slate-600 dark:text-slate-300">
                      {b.archivedAt ? 'Archived' : b.generationStatus}
                    </td>
                    <td className="py-3 px-4 text-xs text-slate-500 tabular-nums whitespace-nowrap">
                      {new Date(b.createdAt).toLocaleDateString()}
                    </td>
                    <td className="py-3 px-4 text-right">
                      <Link
                        to={`/admin/batches/${b.id}`}
                        className="text-xs font-medium text-[#2563EB] hover:underline whitespace-nowrap"
                      >
                        Open →
                      </Link>
                    </td>
                  </tr>
                );
              })
            )}
          </tbody>
        </table>
      </div>
    </AdminLayout>
  );
}

export function AdminNewBatchPage() {
  const { adminUser } = useAuth();
  const { notify } = useToast();

  const [productTypes, setProductTypes] = useState<Array<Omit<ProductType, 'createdAt' | 'updatedAt'>>>(
    DEFAULT_PRODUCT_TYPES
  );
  const [domains, setDomains] = useState<DomainConfig[]>([]);

  const [batchName, setBatchName] = useState('');
  const [productTypeSlug, setProductTypeSlug] = useState('google-review-card');
  const [quantity, setQuantity] = useState(10);
  const [prefix, setPrefix] = useState('WV');
  const [domainId, setDomainId] = useState('');
  const [manufacturingReference, setManufacturingReference] = useState('');
  const [notes, setNotes] = useState('');
  const [idempotencyKey] = useState(() => generateActionId('idem'));

  const [busy, setBusy] = useState(false);
  const [pdfBusy, setPdfBusy] = useState(false);
  const [progress, setProgress] = useState({ done: 0, total: 0 });
  const [error, setError] = useState('');
  const [result, setResult] = useState<{ batch: Batch; keys: GeneratedKeyPair[] } | null>(null);

  useEffect(() => {
    listProductTypes()
      .then((list) => {
        const activeTypes = list.filter((p) => p.isActive);
        if (activeTypes.length > 0) {
          setProductTypes(activeTypes);
          setProductTypeSlug((prev) =>
            activeTypes.some((p) => p.slug === prev) ? prev : activeTypes[0].slug
          );
        }
      })
      .catch(() => {});
    listDomains()
      .then((list) => {
        setDomains(list);
        const def = list.find((d) => d.isDefault);
        if (def) setDomainId(def.id);
      })
      .catch(() => {});
  }, []);

  const selectedDomain = domains.find((d) => d.id === domainId);
  const effectiveHostname = selectedDomain?.hostname || window.location.host;
  const effectiveProtocol: 'https' | 'http' =
    selectedDomain?.protocol || (window.location.protocol === 'https:' ? 'https' : 'http');

  const handleGenerate = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!adminUser) return;
    if (!batchName.trim()) {
      setError('Please enter a batch name.');
      return;
    }
    if (quantity < 1 || quantity > 500) {
      setError('Quantity must be between 1 and 500 products per batch.');
      return;
    }

    const pt = productTypes.find((p) => p.slug === productTypeSlug) || productTypes[0];
    setBusy(true);
    setError('');
    setProgress({ done: 0, total: quantity });

    try {
      const res = await createBatchWithProducts(
        {
          batchName,
          productTypeSlug: pt.slug,
          productTypeName: pt.name,
          quantity,
          prefix,
          domainId: selectedDomain?.id || '',
          hostname: effectiveHostname,
          protocol: effectiveProtocol,
          manufacturingReference,
          notes,
          idempotencyKey,
        },
        adminUser.uid,
        (done, total) => setProgress({ done, total })
      );
      setResult(res);
      notify(`Generated ${res.keys.length} products in ${res.batch.batchCode}.`, 'success');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Batch generation failed.');
    } finally {
      setBusy(false);
    }
  };

  const downloadPrivateKeysCsv = () => {
    if (!result) return;
    downloadCsv(
      `${result.batch.batchCode}-CONFIDENTIAL-activation-keys.csv`,
      ['Batch ID', 'Card ID', 'Permanent URL', 'Private Activation Key'],
      result.keys.map((k) => [result.batch.batchCode, k.cardCode, k.permanentUrl, k.activationKey])
    );
  };

  const downloadPublicManufacturingCsv = () => {
    if (!result) return;
    downloadCsv(
      `${result.batch.batchCode}-public-manufacturing.csv`,
      ['Batch ID', 'Batch Name', 'Card ID', 'Product Type', 'Permanent URL', 'QR Sheet PDF'],
      result.keys.map((k) => [
        result.batch.batchCode,
        result.batch.batchName,
        k.cardCode,
        result.batch.productTypeName || '',
        k.permanentUrl,
        `${result.batch.batchCode}-qr-codes.pdf`,
      ])
    );
  };

  const handleDownloadBatchPdf = async () => {
    if (!result) return;
    setPdfBusy(true);
    try {
      await downloadBatchQrGridPdf(result.batch.batchCode, result.batch.batchName, result.keys);
      notify('Downloaded printable batch QR codes PDF.', 'success');
    } catch {
      notify('PDF generation failed. Please try again.', 'error');
    } finally {
      setPdfBusy(false);
    }
  };

  return (
    <AdminLayout title="Create New Batch" breadcrumb="Admin / Batches / New" actions={<span />}>
      {result ? (
        <div className="max-w-3xl space-y-6">
          <div className="bg-white dark:bg-[#111827] border border-slate-200 dark:border-slate-800 rounded-xl p-8">
            <div className="flex items-start gap-3 mb-4">
              <CheckCircle2 className="w-6 h-6 text-emerald-600 shrink-0 mt-0.5" aria-hidden="true" />
              <div>
                <h2 className="text-xl font-bold">Batch generated successfully</h2>
                <p className="text-sm text-slate-600 dark:text-slate-400 mt-1">
                  {result.keys.length} unique products created in{' '}
                  <span className="font-mono">{result.batch.batchCode}</span>.
                </p>
              </div>
            </div>

            <div className="my-6 p-4 rounded-xl bg-amber-50 dark:bg-amber-950/30 border border-amber-200 dark:border-amber-900 flex items-start gap-3 text-sm text-amber-900 dark:text-amber-200">
              <AlertTriangle className="w-5 h-5 shrink-0 mt-0.5" aria-hidden="true" />
              <div>
                <strong>One-time confidential export:</strong> Activation keys are stored only as
                SHA-256 hashes in the database. Download and save the private activation key file
                now before leaving this page.
              </div>
            </div>

            <div className="grid sm:grid-cols-2 gap-3 mb-6">
              <button
                type="button"
                onClick={downloadPrivateKeysCsv}
                className="inline-flex items-center justify-center gap-2 px-4 py-3 rounded-lg bg-[#0F172A] dark:bg-blue-600 text-white text-sm font-medium hover:bg-slate-800 cursor-pointer"
              >
                <FileSpreadsheet className="w-4 h-4" aria-hidden="true" />
                Download Private Keys CSV
              </button>
              <button
                type="button"
                onClick={() =>
                  downloadActivationKeyInsertsPdf(
                    result.batch.batchCode,
                    result.batch.batchName,
                    result.keys
                  )
                }
                className="inline-flex items-center justify-center gap-2 px-4 py-3 rounded-lg bg-[#2563EB] text-white text-sm font-medium hover:bg-[#1D4ED8] cursor-pointer"
              >
                <FileText className="w-4 h-4" aria-hidden="true" />
                Download Private Key Inserts PDF
              </button>
              <button
                type="button"
                onClick={downloadPublicManufacturingCsv}
                className="inline-flex items-center justify-center gap-2 px-4 py-2.5 rounded-lg border border-slate-300 dark:border-slate-700 text-sm font-medium hover:bg-slate-50 dark:hover:bg-slate-800 cursor-pointer"
              >
                <Download className="w-4 h-4" aria-hidden="true" />
                Public Manufacturing CSV
              </button>
              <button
                type="button"
                disabled={pdfBusy}
                onClick={handleDownloadBatchPdf}
                className="inline-flex items-center justify-center gap-2 px-4 py-2.5 rounded-lg border border-slate-300 dark:border-slate-700 text-sm font-medium hover:bg-slate-50 dark:hover:bg-slate-800 cursor-pointer disabled:opacity-60"
              >
                <Download className="w-4 h-4" aria-hidden="true" />
                {pdfBusy ? 'Generating PDF…' : 'Download Batch QR Codes (PDF)'}
              </button>
            </div>

            <div className="border border-slate-200 dark:border-slate-800 rounded-lg overflow-hidden max-h-72 overflow-y-auto mb-6">
              <table className="w-full text-xs text-left">
                <thead className="bg-slate-50 dark:bg-slate-800/70 sticky top-0 text-slate-500">
                  <tr>
                    <th className="py-2 px-3 font-medium">Card ID</th>
                    <th className="py-2 px-3 font-medium">Private Activation Key</th>
                    <th className="py-2 px-3 font-medium">Permanent URL</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 dark:divide-slate-800 font-mono">
                  {result.keys.slice(0, 50).map((k) => (
                    <tr key={k.cardCode}>
                      <td className="py-2 px-3 font-medium">{k.cardCode}</td>
                      <td className="py-2 px-3 text-[#2563EB]">{k.activationKey}</td>
                      <td className="py-2 px-3 text-slate-500 truncate max-w-xs">{k.permanentUrl}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>

            <Link
              to={`/admin/batches/${result.batch.id}`}
              className="inline-flex items-center justify-center px-5 py-2.5 rounded-lg border border-slate-300 dark:border-slate-700 text-sm font-medium hover:bg-slate-50 dark:hover:bg-slate-800"
            >
              Open Batch Detail Page →
            </Link>
          </div>
        </div>
      ) : (
        <form
          onSubmit={handleGenerate}
          className="max-w-2xl bg-white dark:bg-[#111827] border border-slate-200 dark:border-slate-800 rounded-xl p-7 space-y-5"
        >
          <div>
            <label htmlFor="batch-name" className="block text-sm font-medium mb-1.5">
              Batch name
            </label>
            <input
              id="batch-name"
              required
              value={batchName}
              onChange={(e) => setBatchName(e.target.value)}
              placeholder="e.g. Google Review Batch 001"
              className="w-full px-3.5 py-2.5 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 text-sm"
            />
          </div>

          <div className="grid sm:grid-cols-2 gap-4">
            <div>
              <label htmlFor="batch-type" className="block text-sm font-medium mb-1.5">
                Product type
              </label>
              <select
                id="batch-type"
                value={productTypeSlug}
                onChange={(e) => setProductTypeSlug(e.target.value)}
                className="w-full px-3.5 py-2.5 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 text-sm"
              >
                {productTypes.map((pt) => (
                  <option key={pt.slug} value={pt.slug}>
                    {pt.name}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label htmlFor="batch-qty" className="block text-sm font-medium mb-1.5">
                Quantity (1–500)
              </label>
              <input
                id="batch-qty"
                type="number"
                min={1}
                max={500}
                required
                value={quantity}
                onChange={(e) => setQuantity(Number(e.target.value))}
                className="w-full px-3.5 py-2.5 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 text-sm tabular-nums"
              />
            </div>
          </div>

          <div className="grid sm:grid-cols-2 gap-4">
            <div>
              <label htmlFor="batch-prefix" className="block text-sm font-medium mb-1.5">
                Public ID prefix
              </label>
              <input
                id="batch-prefix"
                maxLength={6}
                value={prefix}
                onChange={(e) => setPrefix(e.target.value.toUpperCase())}
                className="w-full px-3.5 py-2.5 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 font-mono text-sm uppercase"
              />
            </div>
            <div>
              <label htmlFor="batch-domain" className="block text-sm font-medium mb-1.5">
                Redirect domain
              </label>
              <select
                id="batch-domain"
                value={domainId}
                onChange={(e) => setDomainId(e.target.value)}
                className="w-full px-3.5 py-2.5 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 text-sm"
              >
                <option value="">Current host ({window.location.host})</option>
                {domains.map((d) => (
                  <option key={d.id} value={d.id}>
                    {d.hostname} {d.isDefault ? '(default)' : ''}
                  </option>
                ))}
              </select>
            </div>
          </div>

          <div>
            <label htmlFor="batch-ref" className="block text-sm font-medium mb-1.5">
              Manufacturing reference (optional)
            </label>
            <input
              id="batch-ref"
              value={manufacturingReference}
              onChange={(e) => setManufacturingReference(e.target.value)}
              placeholder="PO-2026-014"
              className="w-full px-3.5 py-2.5 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 text-sm"
            />
          </div>

          <div>
            <label htmlFor="batch-notes" className="block text-sm font-medium mb-1.5">
              Internal notes (optional)
            </label>
            <textarea
              id="batch-notes"
              rows={3}
              value={notes}
              onChange={(e) => setNotes(e.target.value)}
              className="w-full px-3.5 py-2.5 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 text-sm"
            />
          </div>

          <p className="text-xs text-slate-500">
            Permanent URL preview:{' '}
            <span className="font-mono text-slate-800 dark:text-slate-200">
              {effectiveProtocol}://{effectiveHostname}/c/{prefix || 'WV'}8K4M2X
            </span>
          </p>

          {busy && progress.total > 0 && (
            <div className="space-y-1.5">
              <div className="flex justify-between text-xs text-slate-600 tabular-nums">
                <span>Generating products & hashed keys...</span>
                <span>
                  {progress.done} / {progress.total}
                </span>
              </div>
              <div className="h-2 bg-slate-200 dark:bg-slate-800 rounded-full overflow-hidden">
                <div
                  className="h-full bg-[#2563EB] transition-all"
                  style={{ width: `${(progress.done / progress.total) * 100}%` }}
                />
              </div>
            </div>
          )}

          {error && (
            <p role="alert" className="text-sm text-red-600 bg-red-50 border border-red-200 rounded-lg p-3">
              {error}
            </p>
          )}

          <button
            type="submit"
            disabled={busy}
            className="w-full py-3 rounded-lg bg-[#2563EB] text-white text-sm font-medium hover:bg-[#1D4ED8] cursor-pointer disabled:opacity-60"
          >
            {busy ? 'Generating Batch...' : `Generate Batch (${quantity} Products)`}
          </button>
        </form>
      )}
    </AdminLayout>
  );
}

export function AdminBatchDetailPage() {
  const { id } = useParams<{ id: string }>();
  const { adminUser } = useAuth();
  const { notify } = useToast();

  const [batch, setBatch] = useState<Batch | null>(null);
  const [products, setProducts] = useState<MergedProduct[]>([]);
  const [loading, setLoading] = useState(true);
  const [search, setSearch] = useState('');
  const [statusFilter, setStatusFilter] = useState('all');
  const [archiveOpen, setArchiveOpen] = useState(false);
  const [exporting, setExporting] = useState(false);

  const [sheetOpts, setSheetOpts] = useState<PrintableSheetOptions>({
    paperSize: 'a4',
    preset: 'cr80',
    ...SHEET_PRESETS.cr80,
    gapXMm: 6,
    gapYMm: 6,
    marginMm: 14,
    includeCardId: true,
    includeCutGuides: true,
    title: 'WAVEit',
  });

  useEffect(() => {
    if (!id) return;
    Promise.all([getBatch(id), listMergedProducts({ batchId: id })])
      .then(([b, p]) => {
        setBatch(b);
        setProducts(p);
        if (b) setSheetOpts((prev) => ({ ...prev, title: b.batchName }));
      })
      .finally(() => setLoading(false));
  }, [id]);

  if (loading) {
    return (
      <AdminLayout title="Batch Details" breadcrumb="Admin / Batches">
        <p className="text-sm text-slate-500">Loading batch...</p>
      </AdminLayout>
    );
  }

  if (!batch) {
    return (
      <AdminLayout title="Batch Not Found" breadcrumb="Admin / Batches">
        <p className="text-sm text-slate-600">This batch could not be found.</p>
      </AdminLayout>
    );
  }

  const activated = products.filter((p) => p.cardStatus === 'active').length;
  const unactivated = products.filter((p) => p.cardStatus === 'unactivated').length;
  const suspended = products.filter((p) => p.cardStatus === 'suspended').length;
  const rate = calculateActivationRate(activated, products.length);

  const filtered = products.filter((p) => {
    const matchSearch =
      p.cardCode.toLowerCase().includes(search.toLowerCase()) ||
      (p.customerName || '').toLowerCase().includes(search.toLowerCase());
    const matchStatus = statusFilter === 'all' || p.cardStatus === statusFilter;
    return matchSearch && matchStatus;
  });

  const handlePublicCsv = () => {
    downloadCsv(
      `${batch.batchCode}-public-manufacturing.csv`,
      ['Batch ID', 'Batch Name', 'Card ID', 'Product Type', 'Permanent URL', 'QR Sheet PDF'],
      products.map((p) => [
        batch.batchCode,
        batch.batchName,
        p.cardCode,
        p.productTypeName || p.productTypeSlug,
        p.permanentUrl,
        `${batch.batchCode}-qr-codes.pdf`,
      ])
    );
  };

  const handleBatchQrPdf = async () => {
    setExporting(true);
    try {
      await downloadBatchQrGridPdf(batch.batchCode, batch.batchName, products);
      notify('Downloaded printable batch QR codes PDF.', 'success');
    } catch {
      notify('PDF generation failed. Please try again.', 'error');
    } finally {
      setExporting(false);
    }
  };

  const handlePrintablePdf = async () => {
    setExporting(true);
    try {
      await downloadPrintableQrSheetPdf(batch.batchCode, products, sheetOpts);
      notify('Generated printable public QR sheet PDF.', 'success');
    } catch {
      notify('PDF generation failed.', 'error');
    } finally {
      setExporting(false);
    }
  };

  const handleArchive = async () => {
    if (!adminUser) return;
    const now = new Date().toISOString();
    await updateBatchMeta(batch.id, { archivedAt: now }, adminUser.uid);
    setBatch({ ...batch, archivedAt: now });
    setArchiveOpen(false);
    notify('Batch archived. Existing live products remain active.', 'info');
  };

  return (
    <AdminLayout
      title={batch.batchName}
      breadcrumb={`Admin / Batches / ${batch.batchCode}`}
      actions={
        !batch.archivedAt ? (
          <button
            type="button"
            onClick={() => setArchiveOpen(true)}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg border border-slate-300 dark:border-slate-700 text-xs font-medium hover:bg-slate-50 dark:hover:bg-slate-800 cursor-pointer"
          >
            <Archive className="w-3.5 h-3.5" aria-hidden="true" />
            Archive Batch
          </button>
        ) : undefined
      }
    >
      <div className="grid grid-cols-2 lg:grid-cols-5 gap-4 mb-6">
        <div className="bg-white dark:bg-[#111827] border border-slate-200 dark:border-slate-800 rounded-xl p-4">
          <div className="text-xs text-slate-500">Total units</div>
          <div className="text-2xl font-bold tabular-nums mt-1">{products.length}</div>
        </div>
        <div className="bg-white dark:bg-[#111827] border border-slate-200 dark:border-slate-800 rounded-xl p-4">
          <div className="text-xs text-slate-500">Activated</div>
          <div className="text-2xl font-bold tabular-nums mt-1 text-emerald-700 dark:text-emerald-400">
            {activated}
          </div>
        </div>
        <div className="bg-white dark:bg-[#111827] border border-slate-200 dark:border-slate-800 rounded-xl p-4">
          <div className="text-xs text-slate-500">Unactivated</div>
          <div className="text-2xl font-bold tabular-nums mt-1">{unactivated}</div>
        </div>
        <div className="bg-white dark:bg-[#111827] border border-slate-200 dark:border-slate-800 rounded-xl p-4">
          <div className="text-xs text-slate-500">Suspended</div>
          <div className="text-2xl font-bold tabular-nums mt-1">{suspended}</div>
        </div>
        <div className="bg-white dark:bg-[#111827] border border-slate-200 dark:border-slate-800 rounded-xl p-4">
          <div className="text-xs text-slate-500">Activation rate</div>
          <div className="text-2xl font-bold tabular-nums mt-1">{rate}%</div>
        </div>
      </div>

      {/* Exports & Printable Sheet Builder */}
      <div className="bg-white dark:bg-[#111827] border border-slate-200 dark:border-slate-800 rounded-xl p-6 mb-6 space-y-5">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <h2 className="text-sm font-semibold">Manufacturing exports (public QR codes only)</h2>
          <div className="flex flex-wrap gap-2">
            <button
              type="button"
              onClick={handlePublicCsv}
              className="px-3.5 py-2 rounded-lg border border-slate-300 dark:border-slate-700 text-xs font-medium hover:bg-slate-50 dark:hover:bg-slate-800 cursor-pointer"
            >
              Export CSV
            </button>
            <button
              type="button"
              disabled={exporting || products.length === 0}
              onClick={handleBatchQrPdf}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg bg-[#0F172A] dark:bg-blue-600 text-white text-xs font-medium hover:bg-slate-800 dark:hover:bg-blue-700 cursor-pointer disabled:opacity-60"
            >
              <Download className="w-3.5 h-3.5" aria-hidden="true" />
              {exporting ? 'Generating PDF…' : 'Download QR Codes (PDF)'}
            </button>
          </div>
        </div>

        <div className="pt-4 border-t border-slate-100 dark:border-slate-800 grid grid-cols-2 sm:grid-cols-4 lg:grid-cols-6 gap-3 text-xs">
          <div>
            <label htmlFor="sh-preset" className="block text-slate-500 mb-1">
              Layout preset
            </label>
            <select
              id="sh-preset"
              value={sheetOpts.preset}
              onChange={(e) => {
                const preset = e.target.value as PrintableSheetOptions['preset'];
                setSheetOpts((prev) => ({ ...prev, preset, ...SHEET_PRESETS[preset] }));
              }}
              className="w-full px-2.5 py-1.5 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900"
            >
              {Object.entries(SHEET_PRESETS).map(([k, v]) => (
                <option key={k} value={k}>
                  {v.label}
                </option>
              ))}
            </select>
          </div>
          <div>
            <label htmlFor="sh-paper" className="block text-slate-500 mb-1">
              Paper size
            </label>
            <select
              id="sh-paper"
              value={sheetOpts.paperSize}
              onChange={(e) =>
                setSheetOpts((prev) => ({ ...prev, paperSize: e.target.value as 'a4' | 'letter' }))
              }
              className="w-full px-2.5 py-1.5 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900"
            >
              <option value="a4">A4</option>
              <option value="letter">Letter</option>
            </select>
          </div>
          <div>
            <label htmlFor="sh-qr-mm" className="block text-slate-500 mb-1">
              QR size (mm)
            </label>
            <input
              id="sh-qr-mm"
              type="number"
              value={sheetOpts.qrSizeMm}
              onChange={(e) => setSheetOpts((prev) => ({ ...prev, qrSizeMm: Number(e.target.value) }))}
              className="w-full px-2.5 py-1.5 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 tabular-nums"
            />
          </div>
          <div>
            <label htmlFor="sh-cols" className="block text-slate-500 mb-1">
              Cols × Rows
            </label>
            <div className="flex gap-1">
              <input
                id="sh-cols"
                type="number"
                min={1}
                max={8}
                aria-label="Columns"
                value={sheetOpts.columns}
                onChange={(e) => setSheetOpts((prev) => ({ ...prev, columns: Number(e.target.value) }))}
                className="w-1/2 px-2 py-1.5 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 tabular-nums"
              />
              <input
                type="number"
                min={1}
                max={12}
                aria-label="Rows"
                value={sheetOpts.rows}
                onChange={(e) => setSheetOpts((prev) => ({ ...prev, rows: Number(e.target.value) }))}
                className="w-1/2 px-2 py-1.5 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 tabular-nums"
              />
            </div>
          </div>
          <div className="flex flex-col justify-end gap-1.5">
            <label className="inline-flex items-center gap-1.5 cursor-pointer">
              <input
                type="checkbox"
                checked={sheetOpts.includeCardId}
                onChange={(e) => setSheetOpts((prev) => ({ ...prev, includeCardId: e.target.checked }))}
              />
              Print ID
            </label>
            <label className="inline-flex items-center gap-1.5 cursor-pointer">
              <input
                type="checkbox"
                checked={sheetOpts.includeCutGuides}
                onChange={(e) => setSheetOpts((prev) => ({ ...prev, includeCutGuides: e.target.checked }))}
              />
              Cut guides
            </label>
          </div>
          <div className="flex items-end">
            <button
              type="button"
              disabled={exporting || products.length === 0}
              onClick={handlePrintablePdf}
              className="w-full px-3 py-2 rounded-lg bg-[#2563EB] text-white font-medium hover:bg-[#1D4ED8] cursor-pointer disabled:opacity-60"
            >
              {exporting ? 'Building…' : 'Printable PDF'}
            </button>
          </div>
        </div>
      </div>

      {/* Filter & Products Table */}
      <div className="flex flex-col sm:flex-row gap-3 mb-4">
        <input
          type="search"
          aria-label="Search products in batch"
          value={search}
          onChange={(e) => setSearch(e.target.value)}
          placeholder="Search Product ID or customer..."
          className="w-full sm:w-72 px-3.5 py-2 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-[#111827] text-sm"
        />
        <select
          aria-label="Filter by status"
          value={statusFilter}
          onChange={(e) => setStatusFilter(e.target.value)}
          className="px-3.5 py-2 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-[#111827] text-sm"
        >
          <option value="all">All statuses</option>
          <option value="unactivated">Unactivated</option>
          <option value="active">Active</option>
          <option value="suspended">Suspended</option>
          <option value="retired">Retired</option>
        </select>
      </div>

      <div className="bg-white dark:bg-[#111827] border border-slate-200 dark:border-slate-800 rounded-xl overflow-x-auto">
        <table className="w-full text-sm text-left">
          <thead className="border-b border-slate-200 dark:border-slate-800 text-xs text-slate-500">
            <tr>
              <th className="py-3 px-4 font-medium">Product ID</th>
              <th className="py-3 px-4 font-medium">Status</th>
              <th className="py-3 px-4 font-medium">NFC</th>
              <th className="py-3 px-4 font-medium">Destination</th>
              <th className="py-3 px-4 font-medium text-right">Scans</th>
              <th className="py-3 px-4 font-medium text-right">Action</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
            {filtered.map((p) => (
              <tr key={p.cardCode} className="hover:bg-slate-50/70 dark:hover:bg-slate-800/40">
                <td className="py-3 px-4 font-mono font-medium">{p.cardCode}</td>
                <td className="py-3 px-4">
                  <StatusText status={p.cardStatus} />
                </td>
                <td className="py-3 px-4 text-xs text-slate-600 dark:text-slate-400">
                  {formatNfcStatusLabel(p.nfcStatus)}
                </td>
                <td className="py-3 px-4 text-xs text-slate-600 dark:text-slate-300 max-w-xs truncate">
                  {p.destinationUrl || '—'}
                </td>
                <td className="py-3 px-4 text-right tabular-nums">{p.scanCount}</td>
                <td className="py-3 px-4 text-right">
                  <Link
                    to={`/admin/products/${p.cardCode}`}
                    className="text-xs font-medium text-[#2563EB] hover:underline"
                  >
                    Manage →
                  </Link>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>

      <ConfirmDialog
        open={archiveOpen}
        title="Archive this batch?"
        description="Archiving hides this batch from active manufacturing lists. Already activated products will continue redirecting normally."
        confirmLabel="Archive batch"
        onConfirm={handleArchive}
        onCancel={() => setArchiveOpen(false)}
      />
    </AdminLayout>
  );
}
