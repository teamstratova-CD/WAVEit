import type { DeviceCategory, ScanEvent, ScanSource } from '../types/waveit';

export function detectDeviceCategory(userAgent: string): DeviceCategory {
  const ua = userAgent.toLowerCase();
  if (!ua) return 'unknown';
  if (/ipad|tablet|playbook|silk/.test(ua) || (/android/.test(ua) && !/mobile/.test(ua))) {
    return 'tablet';
  }
  if (/mobi|iphone|ipod|android|blackberry|iemobile|opera mini/.test(ua)) {
    return 'mobile';
  }
  return 'desktop';
}

export function detectBrowserCategory(userAgent: string): string {
  const ua = userAgent.toLowerCase();
  if (ua.includes('edg/')) return 'Edge';
  if (ua.includes('opr/') || ua.includes('opera')) return 'Opera';
  if (ua.includes('chrome') && !ua.includes('edg/')) return 'Chrome';
  if (ua.includes('safari') && !ua.includes('chrome')) return 'Safari';
  if (ua.includes('firefox')) return 'Firefox';
  return 'Other';
}

export function parseScanSource(sourceParam: string | null): ScanSource {
  const s = (sourceParam ?? '').toLowerCase();
  if (s === 'qr') return 'qr';
  if (s === 'nfc') return 'nfc';
  return 'direct';
}

export interface DailySeriesPoint {
  date: string;
  label: string;
  scans: number;
}

export function aggregateScansByDay(events: ScanEvent[], days = 14): DailySeriesPoint[] {
  const buckets = new Map<string, number>();
  const now = new Date();
  for (let i = days - 1; i >= 0; i--) {
    const d = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate() - i));
    const key = d.toISOString().slice(0, 10);
    buckets.set(key, 0);
  }
  for (const ev of events) {
    const key = (ev.scannedAt || '').slice(0, 10);
    if (buckets.has(key)) {
      buckets.set(key, (buckets.get(key) ?? 0) + 1);
    }
  }
  return Array.from(buckets.entries()).map(([date, scans]) => {
    const [, m, d] = date.split('-');
    return { date, label: `${m}/${d}`, scans };
  });
}

export function countScansInWindow(events: ScanEvent[], days: number): number {
  const cutoff = Date.now() - days * 86400 * 1000;
  return events.filter((e) => {
    const ts = Date.parse(e.scannedAt);
    return !Number.isNaN(ts) && ts >= cutoff;
  }).length;
}

export function countScansToday(events: ScanEvent[]): number {
  const today = new Date().toISOString().slice(0, 10);
  return events.filter((e) => (e.scannedAt || '').slice(0, 10) === today).length;
}
