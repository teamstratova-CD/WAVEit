import React, { useMemo } from 'react';
import {
  BadgeCheck,
  Briefcase,
  Building2,
  Download,
  Eye,
  Facebook,
  Globe,
  Instagram,
  Link2,
  Linkedin,
  Mail,
  MessageCircle,
  Music2,
  Phone,
  Share2,
  Youtube,
} from 'lucide-react';
import type { DigitalProfile, ProfileLinkPlatform, PublicProfile } from '../types/waveit';
import { buildVCardString, getInitials, isSafeAvatarUrl } from '../utils/digitalProfile';

type CardProfileData = Omit<DigitalProfile, 'sortOrder'> | PublicProfile;

const ACCENT_THEMES: Record<string, { bg: string; glow: string; ring: string }> = {
  '#2563EB': {
    bg: 'from-[#0B1633] via-[#132C6B] to-[#080F22]',
    glow: 'bg-blue-500/35',
    ring: 'ring-blue-200/70',
  },
  '#0F172A': {
    bg: 'from-[#090D16] via-[#1E293B] to-[#020617]',
    glow: 'bg-slate-400/25',
    ring: 'ring-white/60',
  },
  '#7C3AED': {
    bg: 'from-[#180A33] via-[#4C1D95] to-[#0F0720]',
    glow: 'bg-violet-500/35',
    ring: 'ring-violet-200/70',
  },
  '#059669': {
    bg: 'from-[#04231A] via-[#065F46] to-[#02140E]',
    glow: 'bg-emerald-400/30',
    ring: 'ring-emerald-200/70',
  },
  '#E11D48': {
    bg: 'from-[#2A0815] via-[#881337] to-[#14040A]',
    glow: 'bg-rose-500/35',
    ring: 'ring-rose-200/70',
  },
  '#D97706': {
    bg: 'from-[#271504] via-[#78350F] to-[#120A02]',
    glow: 'bg-amber-400/30',
    ring: 'ring-amber-200/70',
  },
};

function getTheme(accentColor?: string) {
  const key = (accentColor || '').toUpperCase();
  return (
    ACCENT_THEMES[key] ||
    Object.entries(ACCENT_THEMES).find(([k]) => k.toUpperCase() === key)?.[1] ||
    ACCENT_THEMES['#2563EB']
  );
}

function PlatformIcon({ platform }: { platform: ProfileLinkPlatform }) {
  const cls = 'w-5 h-5 text-white shrink-0';
  switch (platform) {
    case 'instagram':
      return <Instagram className={cls} aria-hidden="true" />;
    case 'facebook':
      return <Facebook className={cls} aria-hidden="true" />;
    case 'tiktok':
      return <Music2 className={cls} aria-hidden="true" />;
    case 'linkedin':
      return <Linkedin className={cls} aria-hidden="true" />;
    case 'whatsapp':
      return <MessageCircle className={cls} aria-hidden="true" />;
    case 'youtube':
      return <Youtube className={cls} aria-hidden="true" />;
    case 'email':
      return <Mail className={cls} aria-hidden="true" />;
    case 'phone':
      return <Phone className={cls} aria-hidden="true" />;
    case 'website':
      return <Globe className={cls} aria-hidden="true" />;
    case 'x':
      return <Share2 className={cls} aria-hidden="true" />;
    default:
      return <Link2 className={cls} aria-hidden="true" />;
  }
}

export function DigitalProfileCardView({
  profile,
  scanCount = 0,
  preview = false,
}: {
  profile: CardProfileData;
  scanCount?: number;
  preview?: boolean;
}) {
  const theme = getTheme(profile.accentColor);
  const avatarValid = Boolean(profile.avatarUrl && isSafeAvatarUrl(profile.avatarUrl));
  const initials = useMemo(() => getInitials(profile.displayName || 'WAVEit'), [profile.displayName]);

  const handleSaveContact = () => {
    const vcardProfile: DigitalProfile = {
      id: 'id' in profile ? profile.id : profile.profileId,
      profileLabel: profile.profileLabel,
      displayName: profile.displayName,
      handle: profile.handle,
      role: profile.role,
      company: profile.company,
      bio: profile.bio,
      destinationUrl: profile.destinationUrl,
      mode: profile.mode,
      avatarUrl: profile.avatarUrl,
      accentColor: profile.accentColor,
      verifiedBadge: profile.verifiedBadge,
      links: profile.links,
      sortOrder: 0,
      updatedAt: profile.updatedAt,
    };
    const vcf = buildVCardString(vcardProfile);
    const blob = new Blob([vcf], { type: 'text/vcard;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    const slug = (profile.displayName || 'contact').toLowerCase().replace(/[^a-z0-9]+/g, '-');
    a.download = `${slug || 'contact'}.vcf`;
    a.click();
    URL.revokeObjectURL(url);
  };

  const containerClass = preview
    ? `relative w-full min-h-[540px] rounded-[28px] overflow-hidden bg-gradient-to-b ${theme.bg} text-white flex flex-col`
    : `relative min-h-screen w-full overflow-x-hidden bg-gradient-to-b ${theme.bg} text-white flex flex-col`;

  return (
    <div className={containerClass}>
      {/* Optional soft blurred photo backdrop inspired by glassmorphic link-in-bio cards */}
      {avatarValid && (
        <img
          src={profile.avatarUrl}
          alt=""
          aria-hidden="true"
          className="pointer-events-none absolute inset-0 w-full h-full object-cover opacity-35 blur-2xl scale-110"
        />
      )}

      {/* Ambient gradient vignette & accent glow */}
      <div
        aria-hidden="true"
        className={`pointer-events-none absolute -top-20 left-1/2 -translate-x-1/2 w-72 h-72 rounded-full blur-3xl ${theme.glow}`}
      />
      <div
        aria-hidden="true"
        className="pointer-events-none absolute inset-0 bg-gradient-to-b from-black/15 via-black/35 to-black/65"
      />

      <div
        className={`relative z-10 flex-1 w-full max-w-[440px] mx-auto px-5 ${
          preview ? 'pt-8 pb-6' : 'pt-12 pb-10'
        } flex flex-col items-center text-center`}
      >
        {/* Centered circular avatar with crisp translucent ring */}
        <div
          className={`w-24 h-24 rounded-full overflow-hidden ring-2 ${theme.ring} bg-white/15 backdrop-blur-md shadow-2xl flex items-center justify-center mb-4`}
        >
          {avatarValid ? (
            <img
              src={profile.avatarUrl}
              alt={profile.displayName}
              className="w-full h-full object-cover"
            />
          ) : (
            <span className="text-2xl font-bold tracking-tight text-white">{initials}</span>
          )}
        </div>

        {/* Display name + optional verified badge */}
        <div className="flex items-center justify-center gap-1.5 max-w-full px-2">
          <h1 className="text-2xl font-bold tracking-[-0.02em] text-white truncate">
            {profile.displayName || 'Your Name'}
          </h1>
          {profile.verifiedBadge && (
            <BadgeCheck
              className="w-5 h-5 text-sky-400 shrink-0 fill-sky-400/20"
              aria-label="Verified profile"
            />
          )}
        </div>

        {/* @handle */}
        {profile.handle && (
          <p className="text-sm font-medium text-white/80 mt-0.5">
            @{profile.handle.replace(/^@+/, '')}
          </p>
        )}

        {/* Role & company glass pill chips */}
        {(profile.role || profile.company) && (
          <div className="flex flex-wrap items-center justify-center gap-2 mt-3">
            {profile.role && (
              <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-white/85 text-slate-900 text-[11px] font-semibold backdrop-blur-md shadow-sm">
                <Briefcase className="w-3 h-3 shrink-0" aria-hidden="true" />
                {profile.role}
              </span>
            )}
            {profile.company && (
              <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-white/85 text-slate-900 text-[11px] font-semibold backdrop-blur-md shadow-sm">
                <Building2 className="w-3 h-3 shrink-0" aria-hidden="true" />
                {profile.company}
              </span>
            )}
          </div>
        )}

        {/* Compact views counter */}
        <div className="mt-3 inline-flex items-center gap-1.5 text-xs font-medium text-white/80 tabular-nums">
          <Eye className="w-3.5 h-3.5" aria-hidden="true" />
          <span>
            {scanCount} {scanCount === 1 ? 'view' : 'views'}
          </span>
        </div>

        {/* Bio / summary */}
        {profile.bio && (
          <p className="mt-3 text-sm text-white/90 leading-relaxed max-w-[320px]">{profile.bio}</p>
        )}

        {/* Stacked translucent glass pill links */}
        <div className="w-full space-y-3 mt-7">
          {profile.links.length === 0 ? (
            <div className="rounded-full border border-dashed border-white/25 bg-white/5 py-3.5 px-5 text-xs text-white/65">
              Add social links or contact details to display them here.
            </div>
          ) : (
            profile.links.map((link) => (
              <a
                key={link.id}
                href={preview ? undefined : link.url}
                onClick={preview ? (e) => e.preventDefault() : undefined}
                target={
                  preview || link.platform === 'email' || link.platform === 'phone'
                    ? undefined
                    : '_blank'
                }
                rel={
                  preview || link.platform === 'email' || link.platform === 'phone'
                    ? undefined
                    : 'noopener noreferrer'
                }
                className="group relative w-full rounded-full bg-white/12 hover:bg-white/22 border border-white/25 backdrop-blur-md py-3.5 px-5 flex items-center justify-center transition-all shadow-sm"
              >
                <span className="absolute left-5 flex items-center justify-center opacity-90 group-hover:opacity-100 transition-opacity">
                  <PlatformIcon platform={link.platform} />
                </span>
                <span className="text-sm font-semibold text-white truncate px-8">{link.label}</span>
              </a>
            ))
          )}
        </div>

        {/* Save Contact (.vcf) action */}
        <button
          type="button"
          onClick={handleSaveContact}
          className="mt-5 inline-flex items-center justify-center gap-2 px-5 py-2.5 rounded-full bg-white text-slate-900 hover:bg-slate-100 text-xs font-semibold shadow-md transition-colors cursor-pointer"
        >
          <Download className="w-3.5 h-3.5" aria-hidden="true" />
          Save Contact (.vcf)
        </button>

        {/* Minimal footer mark */}
        <div className="mt-auto pt-8 text-[11px] font-medium tracking-wider uppercase text-white/45">
          WAVEit
        </div>
      </div>
    </div>
  );
}
