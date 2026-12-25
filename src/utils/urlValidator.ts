export interface UrlValidationResult {
  valid: boolean;
  normalizedUrl: string;
  error?: string;
}

const BLOCKED_PROTOCOLS = ['javascript:', 'data:', 'file:', 'vbscript:', 'blob:', 'ftp:'];

export function validateDestinationUrl(
  rawUrl: string,
  options: { cardCode?: string; ownHosts?: string[] } = {}
): UrlValidationResult {
  let trimmed = rawUrl.trim();
  if (!trimmed) {
    return { valid: false, normalizedUrl: '', error: 'Please enter a destination URL.' };
  }

  const lower = trimmed.toLowerCase();
  for (const proto of BLOCKED_PROTOCOLS) {
    if (lower.startsWith(proto)) {
      return {
        valid: false,
        normalizedUrl: '',
        error: `Unsupported or unsafe URL protocol (${proto}). Use https:// or http://.`,
      };
    }
  }

  if (trimmed.length > 2048) {
    return { valid: false, normalizedUrl: '', error: 'Destination URL must be 2,048 characters or fewer.' };
  }

  if (/\s/.test(trimmed)) {
    return { valid: false, normalizedUrl: '', error: 'Destination URL cannot contain spaces.' };
  }

  // Auto-prepend https:// for bare domains (e.g. "www.stratova.me" or "stratova.me/page")
  // only when no explicit scheme (like "mailto:", "tel:", "custom:") is present.
  const hasScheme = /^[a-z][a-z0-9+.-]*:/i.test(trimmed);
  if (!hasScheme && !trimmed.startsWith('/')) {
    trimmed = `https://${trimmed}`;
  }

  let parsed: URL;
  try {
    parsed = new URL(trimmed);
  } catch {
    return {
      valid: false,
      normalizedUrl: '',
      error: 'Please enter a valid URL starting with https:// or http://.',
    };
  }

  if (parsed.protocol !== 'https:' && parsed.protocol !== 'http:') {
    return {
      valid: false,
      normalizedUrl: '',
      error: 'Only HTTPS and HTTP destination URLs are permitted.',
    };
  }

  if (parsed.username || parsed.password) {
    return {
      valid: false,
      normalizedUrl: '',
      error: 'Destination URLs cannot contain embedded credentials.',
    };
  }

  if (!parsed.hostname || !parsed.hostname.includes('.')) {
    // Allow localhost only when explicitly testing locally without self-loop
    if (parsed.hostname !== 'localhost') {
      return { valid: false, normalizedUrl: '', error: 'Please enter a complete domain name.' };
    }
  }

  const ownHosts = (options.ownHosts ?? []).map((h) => h.toLowerCase());
  const isSelfHost = ownHosts.includes(parsed.host.toLowerCase()) || ownHosts.includes(parsed.hostname.toLowerCase());
  if (isSelfHost && parsed.pathname.toLowerCase().startsWith('/c/')) {
    return {
      valid: false,
      normalizedUrl: '',
      error: 'Destination cannot redirect back to a WAVEit redirect link (redirect loop detected).',
    };
  }

  if (options.cardCode) {
    const escapedCode = options.cardCode.toUpperCase().replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
    const selfCodeRegex = new RegExp(`/C/${escapedCode}(?:/|$)`, 'i');
    if (selfCodeRegex.test(parsed.pathname)) {
      return {
        valid: false,
        normalizedUrl: '',
        error: 'A product cannot redirect to its own permanent URL.',
      };
    }
  }

  return { valid: true, normalizedUrl: parsed.toString() };
}

export function detectDestinationType(url: string): string {
  const lower = url.toLowerCase();
  if (lower.includes('g.page') || lower.includes('search.google.com/local/writereview') || lower.includes('google.com/maps')) {
    return 'Google Review';
  }
  if (lower.includes('instagram.com')) return 'Instagram';
  if (lower.includes('wa.me') || lower.includes('api.whatsapp.com') || lower.includes('whatsapp.com')) return 'WhatsApp';
  if (lower.includes('facebook.com') || lower.includes('fb.com')) return 'Facebook';
  if (lower.includes('menu') || lower.includes('toasttab.com') || lower.includes('ubereats.com')) return 'Restaurant Menu';
  if (lower.includes('linkedin.com')) return 'LinkedIn';
  if (lower.includes('tiktok.com')) return 'TikTok';
  if (lower.includes('youtube.com') || lower.includes('youtu.be')) return 'YouTube';
  return 'Website';
}

export function isSafeDisplayHref(url: string): string | null {
  const res = validateDestinationUrl(url);
  return res.valid ? res.normalizedUrl : null;
}
