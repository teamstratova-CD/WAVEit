import { useEffect, useState } from 'react';
import { generateQrPngDataUrl } from '../utils/qrEngine';
import type { QrSettings } from '../types/waveit';

interface QrPreviewProps {
  value: string;
  size?: number;
  settings?: Partial<QrSettings>;
  className?: string;
}

export function QrPreview({ value, size = 200, settings, className = '' }: QrPreviewProps) {
  const [dataUrl, setDataUrl] = useState<string>('');

  useEffect(() => {
    let active = true;
    if (!value) return;
    generateQrPngDataUrl(value, { ...settings, size: Math.max(size * 2, 480) })
      .then((url) => {
        if (active) setDataUrl(url);
      })
      .catch(() => {});
    return () => {
      active = false;
    };
  }, [value, size, settings?.foreground, settings?.background, settings?.errorCorrectionLevel, settings?.margin]);

  if (!dataUrl) {
    return (
      <div
        className={`flex items-center justify-center bg-slate-100 dark:bg-slate-800 rounded-lg ${className}`}
        style={{ width: size, height: size }}
        aria-label="Loading QR code"
      >
        <span className="text-xs text-slate-400">Generating</span>
      </div>
    );
  }

  return (
    <img
      src={dataUrl}
      alt={`QR code for ${value}`}
      width={size}
      height={size}
      className={`rounded-lg border border-slate-200 dark:border-slate-700 bg-white ${className}`}
    />
  );
}
