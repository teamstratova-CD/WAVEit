import QRCode from 'qrcode';
import JSZip from 'jszip';
import { jsPDF } from 'jspdf';
import type { GeneratedKeyPair, QrSettings } from '../types/waveit';
import { triggerDownload } from './csvExport';

export const DEFAULT_QR_SETTINGS: QrSettings = {
  size: 1024,
  foreground: '#0F172A',
  background: '#FFFFFF',
  errorCorrectionLevel: 'M',
  margin: 4,
};

export async function generateQrPngDataUrl(
  url: string,
  settings: Partial<QrSettings> = {}
): Promise<string> {
  const s = { ...DEFAULT_QR_SETTINGS, ...settings };
  return QRCode.toDataURL(url, {
    width: s.size,
    margin: s.margin,
    errorCorrectionLevel: s.errorCorrectionLevel,
    color: {
      dark: s.foreground,
      light: s.background,
    },
  });
}

export async function generateQrSvgString(
  url: string,
  settings: Partial<QrSettings> = {}
): Promise<string> {
  const s = { ...DEFAULT_QR_SETTINGS, ...settings };
  return QRCode.toString(url, {
    type: 'svg',
    width: s.size,
    margin: s.margin,
    errorCorrectionLevel: s.errorCorrectionLevel,
    color: {
      dark: s.foreground,
      light: s.background,
    },
  });
}

export async function downloadQrPng(
  cardCode: string,
  permanentUrl: string,
  settings: Partial<QrSettings> = {}
): Promise<void> {
  const dataUrl = await generateQrPngDataUrl(permanentUrl, settings);
  const res = await fetch(dataUrl);
  const blob = await res.blob();
  triggerDownload(blob, `${cardCode}.png`);
}

export async function downloadQrSvg(
  cardCode: string,
  permanentUrl: string,
  settings: Partial<QrSettings> = {}
): Promise<void> {
  const svg = await generateQrSvgString(permanentUrl, settings);
  const blob = new Blob([svg], { type: 'image/svg+xml;charset=utf-8' });
  triggerDownload(blob, `${cardCode}.svg`);
}

export async function downloadBatchQrZip(
  batchCode: string,
  items: Array<{ cardCode: string; permanentUrl: string }>,
  format: 'png' | 'svg',
  settings: Partial<QrSettings> = {},
  onProgress?: (done: number, total: number) => void
): Promise<void> {
  const zip = new JSZip();
  const folder = zip.folder(batchCode) ?? zip;

  for (let i = 0; i < items.length; i++) {
    const item = items[i];
    if (format === 'svg') {
      const svg = await generateQrSvgString(item.permanentUrl, settings);
      folder.file(`${item.cardCode}.svg`, svg);
    } else {
      const dataUrl = await generateQrPngDataUrl(item.permanentUrl, settings);
      const base64 = dataUrl.split(',')[1];
      folder.file(`${item.cardCode}.png`, base64, { base64: true });
    }
    if (onProgress) onProgress(i + 1, items.length);
  }

  const blob = await zip.generateAsync({ type: 'blob' });
  triggerDownload(blob, `${batchCode}-qr-${format}.zip`);
}

export interface PrintableSheetOptions {
  paperSize: 'a4' | 'letter';
  preset: 'custom' | 'cr80' | 'keychain' | 'stand' | 'sticker';
  qrSizeMm: number;
  cellWidthMm: number;
  cellHeightMm: number;
  columns: number;
  rows: number;
  gapXMm: number;
  gapYMm: number;
  marginMm: number;
  marginYMm?: number;
  includeCardId: boolean;
  includeCutGuides: boolean;
  title: string;
  filename?: string;
}

export const SHEET_PRESETS: Record<
  PrintableSheetOptions['preset'],
  { label: string; qrSizeMm: number; cellWidthMm: number; cellHeightMm: number; columns: number; rows: number }
> = {
  cr80: { label: 'CR80 Card (85.60 × 53.98 mm)', qrSizeMm: 34, cellWidthMm: 85.6, cellHeightMm: 53.98, columns: 2, rows: 4 },
  keychain: { label: 'NFC Keychain (35 × 35 mm)', qrSizeMm: 22, cellWidthMm: 35, cellHeightMm: 35, columns: 4, rows: 6 },
  stand: { label: 'Acrylic Table Stand (80 × 100 mm)', qrSizeMm: 54, cellWidthMm: 80, cellHeightMm: 100, columns: 2, rows: 2 },
  sticker: { label: 'NFC Sticker (30 × 38 mm)', qrSizeMm: 22, cellWidthMm: 30, cellHeightMm: 38, columns: 5, rows: 6 },
  custom: { label: 'Custom Dimensions', qrSizeMm: 36, cellWidthMm: 50, cellHeightMm: 58, columns: 3, rows: 4 },
};

export async function downloadPrintableQrSheetPdf(
  batchCode: string,
  items: Array<{ cardCode: string; permanentUrl: string }>,
  options: PrintableSheetOptions,
  qrSettings: Partial<QrSettings> = {}
): Promise<void> {
  const doc = new jsPDF({
    orientation: 'portrait',
    unit: 'mm',
    format: options.paperSize,
  });

  const perPage = Math.max(1, options.columns * options.rows);
  const totalPages = Math.max(1, Math.ceil(items.length / perPage));
  const marginX = options.marginMm;
  const marginY = options.marginYMm ?? options.marginMm;
  const labelFontSize = options.cellWidthMm >= 50 ? 9.5 : 7.5;
  const labelSpace = options.includeCardId ? (options.cellWidthMm >= 50 ? 7.5 : 5.5) : 0;

  for (let i = 0; i < items.length; i++) {
    const pageIndex = Math.floor(i / perPage);
    const slot = i % perPage;
    if (i > 0 && slot === 0) {
      doc.addPage();
    }

    const col = slot % options.columns;
    const row = Math.floor(slot / options.columns);
    const x = marginX + col * (options.cellWidthMm + options.gapXMm);
    const y = marginY + row * (options.cellHeightMm + options.gapYMm);

    if (slot === 0) {
      doc.setFont('helvetica', 'normal');
      doc.setFontSize(8.5);
      doc.setTextColor(71, 85, 105);
      doc.text(
        `${options.title} — QR Codes (${batchCode}) — Page ${pageIndex + 1} of ${totalPages}`,
        marginX,
        Math.max(7, marginY - 5)
      );
    }

    if (options.includeCutGuides) {
      doc.setDrawColor(203, 213, 225);
      doc.setLineDashPattern([1.5, 1.5], 0);
      doc.rect(x, y, options.cellWidthMm, options.cellHeightMm);
      doc.setLineDashPattern([], 0);
    }

    const item = items[i];
    const qrDataUrl = await generateQrPngDataUrl(item.permanentUrl, {
      ...qrSettings,
      size: 640,
    });

    const qrX = x + (options.cellWidthMm - options.qrSizeMm) / 2;
    const contentHeight = options.qrSizeMm + labelSpace;
    const qrY = y + Math.max(2, (options.cellHeightMm - contentHeight) / 2);

    doc.addImage(qrDataUrl, 'PNG', qrX, qrY, options.qrSizeMm, options.qrSizeMm);

    if (options.includeCardId) {
      doc.setFont('helvetica', 'bold');
      doc.setFontSize(labelFontSize);
      doc.setTextColor(15, 23, 42);
      const labelGap = options.cellWidthMm >= 50 ? 5.5 : 4;
      doc.text(item.cardCode, x + options.cellWidthMm / 2, qrY + options.qrSizeMm + labelGap, {
        align: 'center',
      });
      doc.setFont('helvetica', 'normal');
    }
  }

  doc.save(options.filename || `${batchCode}-public-qr-sheet.pdf`);
}

/**
 * Generates a single printable A4 PDF containing all QR codes for a batch
 * arranged in a clean 3×4 grid with the corresponding Card ID printed below each QR.
 */
export async function downloadBatchQrGridPdf(
  batchCode: string,
  batchName: string,
  items: Array<{ cardCode: string; permanentUrl: string }>,
  qrSettings: Partial<QrSettings> = {}
): Promise<void> {
  await downloadPrintableQrSheetPdf(
    batchCode,
    items,
    {
      paperSize: 'a4',
      preset: 'custom',
      qrSizeMm: 42,
      cellWidthMm: 56,
      cellHeightMm: 60,
      columns: 3,
      rows: 4,
      gapXMm: 7,
      gapYMm: 7,
      marginMm: 14,
      marginYMm: 18,
      includeCardId: true,
      includeCutGuides: true,
      title: batchName || batchCode,
      filename: `${batchCode}-qr-codes.pdf`,
    },
    qrSettings
  );
}

/**
 * Generates a SEPARATE private activation key insert sheet so private keys
 * are never printed on public-facing QR surfaces.
 */
export function downloadActivationKeyInsertsPdf(
  batchCode: string,
  batchName: string,
  keys: GeneratedKeyPair[],
  paperSize: 'a4' | 'letter' = 'a4'
): void {
  const doc = new jsPDF({ orientation: 'portrait', unit: 'mm', format: paperSize });
  const cols = 2;
  const rows = 5;
  const perPage = cols * rows;
  const marginX = 12;
  const marginY = 16;
  const cellW = 88;
  const cellH = 48;
  const gapX = 8;
  const gapY = 5;

  for (let i = 0; i < keys.length; i++) {
    const slot = i % perPage;
    if (i > 0 && slot === 0) doc.addPage();
    if (slot === 0) {
      doc.setFontSize(8);
      doc.setTextColor(185, 28, 28);
      doc.text(
        `CONFIDENTIAL — PRIVATE ACTIVATION KEY INSERTS — ${batchName} (${batchCode})`,
        marginX,
        10
      );
    }

    const col = slot % cols;
    const row = Math.floor(slot / cols);
    const x = marginX + col * (cellW + gapX);
    const y = marginY + row * (cellH + gapY);

    doc.setDrawColor(148, 163, 184);
    doc.setLineDashPattern([1.2, 1.2], 0);
    doc.rect(x, y, cellW, cellH);
    doc.setLineDashPattern([], 0);

    const k = keys[i];
    doc.setFontSize(10);
    doc.setTextColor(15, 23, 42);
    doc.text('WAVEit Product Activation Insert', x + 6, y + 9);

    doc.setFontSize(8);
    doc.setTextColor(71, 85, 105);
    doc.text(`Product ID: ${k.cardCode}`, x + 6, y + 17);

    doc.setFontSize(8);
    doc.setTextColor(15, 23, 42);
    doc.text('Private Activation Key (keep inside packaging):', x + 6, y + 25);

    doc.setFontSize(11);
    doc.setTextColor(37, 99, 235);
    doc.text(k.activationKey, x + 6, y + 33);

    doc.setFontSize(6.5);
    doc.setTextColor(100, 116, 139);
    doc.text('Scan your product QR or tap NFC, enter this key, and set your destination URL.', x + 6, y + 41, {
      maxWidth: cellW - 12,
    });
  }

  doc.save(`${batchCode}-CONFIDENTIAL-activation-inserts.pdf`);
}
