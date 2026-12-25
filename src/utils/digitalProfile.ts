import type { DigitalProfile, ProfileLink, ProfileLinkPlatform } from '../types/waveit';
import { validateDestinationUrl } from './urlValidator';

export const PROFILE_ACCENT_PRESETS = [
  { label: 'Cobalt', value: '#2563EB' },
  { label: 'Obsidian', value: '#0F172A' },
  { label: 'Violet', value: '#7C3AED' },
  { label: 'Emerald', value: '#059669' },
  { label: 'Rose', value: '#E11D48' },
  { label: 'Amber', value: '#D97706' },
] as const;

export const PROFILE_LINK_PLATFORMS: Array<{
  id: ProfileLinkPlatform;
  label: string;
  placeholder: string;
}> = [
  { id: 'website', label: 'Website', placeholder: 'https://yourwebsite.com' },
  { id: 'instagram', label: 'Instagram', placeholder: 'https://instagram.com/username' },
  { id: 'facebook', label: 'Facebook', placeholder: 'https://facebook.com/page' },
  { id: 'tiktok', label: 'TikTok', placeholder: 'https://tiktok.com/@username' },
  { id: 'linkedin', label: 'LinkedIn', placeholder: 'https://linkedin.com/in/username' },
  { id: 'whatsapp', label: 'WhatsApp', placeholder: 'https://wa.me/15551234567' },
  { id: 'x', label: 'X / Twitter', placeholder: 'https://x.com/username' },
  { id: 'youtube', label: 'YouTube', placeholder: 'https://youtube.com/@channel' },
  { id: 'email', label: 'Email', placeholder: 'you@company.com' },
  { id: 'phone', label: 'Phone', placeholder: '+1 555 123 4567' },
  { id: 'custom', label: 'Custom Link', placeholder: 'https://example.com' },
];

export const MAX_PROFILES_PER_CARD = 12;
export const MAX_LINKS_PER_PROFILE = 12;

export function isDigitalBusinessCard(input: {
  productTypeSlug?: string;
  productTypeName?: string;
}): boolean {
  const slug = (input.productTypeSlug || '').trim().toLowerCase();
  const name = (input.productTypeName || '').trim().toLowerCase();
  return slug === 'digital-business-card' || name.includes('digital business card');
}

function makeShortId(prefix: string): string {
  const rand =
    typeof globalThis.crypto !== 'undefined' && typeof globalThis.crypto.randomUUID === 'function'
      ? globalThis.crypto.randomUUID().replace(/-/g, '').slice(0, 10)
      : Math.random().toString(36).slice(2, 12);
  return `${prefix}_${rand}`;
}

export function normalizeProfileLinkUrl(
  platform: ProfileLinkPlatform,
  rawUrl: string
): { valid: boolean; normalizedUrl: string; error?: string } {
  const value = rawUrl.trim();
  if (!value) {
    return { valid: false, normalizedUrl: '', error: 'Please enter a link value.' };
  }

  if (platform === 'email') {
    const cleanEmail = value.replace(/^mailto:/i, '').trim();
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(cleanEmail)) {
      return { valid: false, normalizedUrl: '', error: 'Please enter a valid email address.' };
    }
    return { valid: true, normalizedUrl: `mailto:${cleanEmail}` };
  }

  if (platform === 'phone') {
    const cleanPhone = value.replace(/^tel:/i, '').replace(/[^\d+\-() ]/g, '').trim();
    const digits = cleanPhone.replace(/\D/g, '');
    if (digits.length < 7 || digits.length > 20) {
      return { valid: false, normalizedUrl: '', error: 'Please enter a valid phone number.' };
    }
    return { valid: true, normalizedUrl: `tel:${cleanPhone.replace(/\s+/g, '')}` };
  }

  if (platform === 'whatsapp' && /^\+?[\d\s\-()]{7,20}$/.test(value)) {
    const digits = value.replace(/\D/g, '');
    return { valid: true, normalizedUrl: `https://wa.me/${digits}` };
  }

  const check = validateDestinationUrl(value);
  if (!check.valid) {
    return { valid: false, normalizedUrl: '', error: check.error || 'Enter a valid http(s) URL.' };
  }
  return { valid: true, normalizedUrl: check.normalizedUrl };
}

export function isSafeAvatarUrl(url?: string): boolean {
  if (!url || !url.trim()) return true;
  const trimmed = url.trim();
  return /^https:\/\/[^\s]+$/i.test(trimmed) || /^http:\/\/[^\s]+$/i.test(trimmed);
}

export function getInitials(name: string): string {
  const parts = name
    .trim()
    .split(/\s+/)
    .filter(Boolean);
  if (parts.length === 0) return 'W';
  if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase();
  return `${parts[0][0]}${parts[parts.length - 1][0]}`.toUpperCase();
}

export function createDefaultProfile(options?: {
  profileLabel?: string;
  displayName?: string;
  handle?: string;
  role?: string;
  company?: string;
  bio?: string;
  destinationUrl?: string;
  mode?: 'card' | 'redirect';
  accentColor?: string;
  links?: ProfileLink[];
  sortOrder?: number;
}): DigitalProfile {
  const now = new Date().toISOString();
  return {
    id: makeShortId('prf'),
    profileLabel: options?.profileLabel?.trim() || 'Work',
    displayName: options?.displayName?.trim() || 'Your Name',
    handle: options?.handle?.trim() || '',
    role: options?.role?.trim() || '',
    company: options?.company?.trim() || '',
    bio: options?.bio?.trim() || '',
    destinationUrl: options?.destinationUrl?.trim() || '',
    mode: options?.mode || 'card',
    avatarUrl: '',
    accentColor: options?.accentColor || '#2563EB',
    verifiedBadge: false,
    links: options?.links ? options.links.map((l) => ({ ...l })) : [],
    sortOrder: options?.sortOrder ?? 0,
    updatedAt: now,
  };
}

export function duplicateProfile(source: DigitalProfile, nextOrder: number): DigitalProfile {
  const now = new Date().toISOString();
  return {
    ...source,
    id: makeShortId('prf'),
    profileLabel: `${source.profileLabel} Copy`.slice(0, 60),
    links: source.links.map((l) => ({ ...l, id: makeShortId('lnk') })),
    sortOrder: nextOrder,
    updatedAt: now,
  };
}

export function reorderProfiles(
  profiles: DigitalProfile[],
  profileId: string,
  direction: 'up' | 'down'
): DigitalProfile[] {
  const ordered = [...profiles].sort((a, b) => a.sortOrder - b.sortOrder);
  const idx = ordered.findIndex((p) => p.id === profileId);
  if (idx === -1) return ordered;
  const swapIdx = direction === 'up' ? idx - 1 : idx + 1;
  if (swapIdx < 0 || swapIdx >= ordered.length) return ordered;

  const next = [...ordered];
  [next[idx], next[swapIdx]] = [next[swapIdx], next[idx]];
  return next.map((p, i) => ({ ...p, sortOrder: i }));
}

export function removeProfile(
  profiles: DigitalProfile[],
  activeProfileId: string,
  targetId: string
): { profiles: DigitalProfile[]; activeProfileId: string; error?: string } {
  if (profiles.length <= 1) {
    return {
      profiles,
      activeProfileId,
      error: 'You must keep at least one profile on your Digital Business Card.',
    };
  }
  const remaining = profiles
    .filter((p) => p.id !== targetId)
    .sort((a, b) => a.sortOrder - b.sortOrder)
    .map((p, i) => ({ ...p, sortOrder: i }));
  const nextActive =
    activeProfileId === targetId ? remaining[0].id : activeProfileId;
  return { profiles: remaining, activeProfileId: nextActive };
}

export function validateDigitalProfile(
  profile: DigitalProfile,
  opts?: { cardCode?: string; ownHosts?: string[] }
): { valid: boolean; error?: string; normalized?: DigitalProfile } {
  const label = profile.profileLabel.trim();
  const displayName = profile.displayName.trim();
  if (label.length < 1 || label.length > 60) {
    return { valid: false, error: 'Profile label must be between 1 and 60 characters.' };
  }
  if (displayName.length < 1 || displayName.length > 80) {
    return { valid: false, error: 'Display name must be between 1 and 80 characters.' };
  }
  if (profile.handle && profile.handle.length > 40) {
    return { valid: false, error: 'Handle must be 40 characters or fewer.' };
  }
  if (profile.role && profile.role.length > 80) {
    return { valid: false, error: 'Role/title must be 80 characters or fewer.' };
  }
  if (profile.company && profile.company.length > 80) {
    return { valid: false, error: 'Company must be 80 characters or fewer.' };
  }
  if (profile.bio && profile.bio.length > 260) {
    return { valid: false, error: 'Bio must be 260 characters or fewer.' };
  }
  if (!isSafeAvatarUrl(profile.avatarUrl)) {
    return { valid: false, error: 'Avatar URL must start with https:// or http://.' };
  }
  const accent = /^#[0-9a-fA-F]{6}$/.test(profile.accentColor)
    ? profile.accentColor
    : '#2563EB';

  let normalizedDestinationUrl = '';
  if (profile.mode === 'redirect') {
    const destCheck = validateDestinationUrl(profile.destinationUrl || '', {
      cardCode: opts?.cardCode,
      ownHosts: opts?.ownHosts,
    });
    if (!destCheck.valid) {
      return { valid: false, error: destCheck.error || 'Enter a valid destination URL for Redirect mode.' };
    }
    normalizedDestinationUrl = destCheck.normalizedUrl;
  } else if (profile.destinationUrl && profile.destinationUrl.trim()) {
    const destCheck = validateDestinationUrl(profile.destinationUrl, {
      cardCode: opts?.cardCode,
      ownHosts: opts?.ownHosts,
    });
    if (!destCheck.valid) {
      return { valid: false, error: destCheck.error || 'Enter a valid destination URL.' };
    }
    normalizedDestinationUrl = destCheck.normalizedUrl;
  }

  const normalizedLinks: ProfileLink[] = [];
  for (const link of profile.links.slice(0, MAX_LINKS_PER_PROFILE)) {
    const linkLabel = (link.label || '').trim();
    if (!linkLabel) {
      return { valid: false, error: 'Each link needs a label.' };
    }
    const check = normalizeProfileLinkUrl(link.platform, link.url);
    if (!check.valid) {
      return { valid: false, error: `${linkLabel}: ${check.error}` };
    }
    normalizedLinks.push({
      id: link.id || makeShortId('lnk'),
      platform: link.platform,
      label: linkLabel.slice(0, 48),
      url: check.normalizedUrl.slice(0, 1024),
    });
  }

  return {
    valid: true,
    normalized: {
      ...profile,
      profileLabel: label,
      displayName,
      handle: (profile.handle || '').trim().replace(/^@+/, ''),
      role: (profile.role || '').trim(),
      company: (profile.company || '').trim(),
      bio: (profile.bio || '').trim(),
      destinationUrl: normalizedDestinationUrl,
      avatarUrl: (profile.avatarUrl || '').trim(),
      accentColor: accent,
      verifiedBadge: Boolean(profile.verifiedBadge),
      links: normalizedLinks,
      updatedAt: new Date().toISOString(),
    },
  };
}

export function buildVCardString(profile: DigitalProfile): string {
  const esc = (s: string) => s.replace(/[\r\n]/g, ' ').replace(/([,;\\])/g, '\\$1');
  const lines = [
    'BEGIN:VCARD',
    'VERSION:3.0',
    `FN:${esc(profile.displayName)}`,
  ];
  if (profile.company) lines.push(`ORG:${esc(profile.company)}`);
  if (profile.role) lines.push(`TITLE:${esc(profile.role)}`);
  if (profile.bio) lines.push(`NOTE:${esc(profile.bio)}`);

  for (const link of profile.links) {
    if (link.platform === 'email') {
      lines.push(`EMAIL:${link.url.replace(/^mailto:/i, '')}`);
    } else if (link.platform === 'phone') {
      lines.push(`TEL;TYPE=CELL:${link.url.replace(/^tel:/i, '')}`);
    } else if (link.platform === 'website') {
      lines.push(`URL:${link.url}`);
    }
  }
  if (profile.destinationUrl && !profile.links.some((l) => l.platform === 'website')) {
    lines.push(`URL:${profile.destinationUrl}`);
  }
  lines.push('END:VCARD');
  return lines.join('\r\n');
}
