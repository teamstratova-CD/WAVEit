// Unambiguous Base32-like alphabet (excludes 0, O, 1, I, L)
const SAFE_ALPHABET = '23456789ABCDEFGHJKMNPQRSTUVWXYZ';

function getCryptoRandomValues(length: number): Uint8Array {
  const bytes = new Uint8Array(length);
  globalThis.crypto.getRandomValues(bytes);
  return bytes;
}

export function randomChars(length: number, alphabet = SAFE_ALPHABET): string {
  const bytes = getCryptoRandomValues(length);
  let out = '';
  for (let i = 0; i < length; i++) {
    out += alphabet[bytes[i] % alphabet.length];
  }
  return out;
}

export function sanitizePrefix(raw: string): string {
  const cleaned = raw.toUpperCase().replace(/[^A-Z0-9]/g, '').slice(0, 6);
  return cleaned || 'WV';
}

export function generateCardCode(prefix = 'WV', bodyLength = 6): string {
  const safePrefix = sanitizePrefix(prefix);
  return `${safePrefix}${randomChars(bodyLength)}`;
}

export function generateActivationKey(): string {
  return `WAVE-${randomChars(4)}-${randomChars(4)}-${randomChars(4)}`;
}

export function normalizeCardCode(raw: string): string {
  return raw.trim().toUpperCase().replace(/[^A-Z0-9-]/g, '');
}

export function normalizeActivationKey(raw: string): string {
  return raw.trim().toUpperCase().replace(/\s+/g, '');
}

export function getKeyHint(activationKey: string): string {
  const normalized = normalizeActivationKey(activationKey);
  const parts = normalized.split('-');
  const tail = parts[parts.length - 1] || normalized.slice(-4);
  return `••••-${tail.slice(-4)}`;
}

export function buildPermanentUrl(hostname: string, protocol: 'https' | 'http', cardCode: string): string {
  const cleanHost = hostname.trim().replace(/^https?:\/\//i, '').replace(/\/+$/, '');
  return `${protocol}://${cleanHost}/c/${normalizeCardCode(cardCode)}`;
}

export function generateActionId(prefix = 'act'): string {
  return `${prefix}_${Date.now().toString(36)}_${randomChars(12).toLowerCase()}`;
}

export function maskEmail(email: string): string {
  const trimmed = email.trim();
  const atIndex = trimmed.indexOf('@');
  if (atIndex <= 1) return '***';
  const local = trimmed.slice(0, atIndex);
  const domain = trimmed.slice(atIndex + 1);
  return `${local[0]}${'*'.repeat(Math.min(Math.max(local.length - 1, 2), 5))}@${domain}`;
}

export function generateHistoryChannelId(): string {
  const bytes = getCryptoRandomValues(32);
  return Array.from(bytes)
    .map((b) => b.toString(16).padStart(2, '0'))
    .join('');
}

