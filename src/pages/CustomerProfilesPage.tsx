import React, { useEffect, useMemo, useState } from 'react';
import { Navigate } from 'react-router-dom';
import {
  ArrowDown,
  ArrowUp,
  BadgeCheck,
  CheckCircle2,
  Copy,
  ExternalLink,
  Plus,
  Radio,
  Trash2,
} from 'lucide-react';
import { CustomerShell } from './CustomerPortalPages';
import { ConfirmDialog } from '../components/ConfirmDialog';
import { DigitalProfileCardView } from '../components/DigitalProfileCardView';
import { useAuth } from '../components/AuthContext';
import { useToast } from '../components/ToastContext';
import { saveOwnerProfiles } from '../services/waveitApi';
import type { DigitalProfile, ProfileLink, ProfileLinkPlatform } from '../types/waveit';
import {
  createDefaultProfile,
  duplicateProfile,
  isDigitalBusinessCard,
  MAX_LINKS_PER_PROFILE,
  MAX_PROFILES_PER_CARD,
  PROFILE_ACCENT_PRESETS,
  PROFILE_LINK_PLATFORMS,
  removeProfile,
  reorderProfiles,
  validateDigitalProfile,
} from '../utils/digitalProfile';

function makeLinkId(): string {
  return `lnk_${Math.random().toString(36).slice(2, 10)}`;
}

export function CustomerProfilesPage() {
  const { ownerAuthReady, ownerSession, updateActiveOwnerCard } = useAuth();
  const { notify } = useToast();

  const initialProfiles = useMemo<DigitalProfile[]>(() => {
    if (!ownerSession) return [];
    const existing = ownerSession.vault.profiles;
    if (existing && existing.length > 0) {
      return [...existing].sort((a, b) => a.sortOrder - b.sortOrder);
    }
    return [
      createDefaultProfile({
        profileLabel: 'Primary',
        displayName: 'Your Name',
        destinationUrl: ownerSession.redirect.destinationUrl || '',
        mode: ownerSession.redirect.activeProfileMode || 'card',
        links: ownerSession.redirect.destinationUrl
          ? [
              {
                id: makeLinkId(),
                platform: 'website',
                label: 'Website',
                url: ownerSession.redirect.destinationUrl,
              },
            ]
          : [],
        sortOrder: 0,
      }),
    ];
  }, [ownerSession?.cardCode]);

  const [profiles, setProfiles] = useState<DigitalProfile[]>(initialProfiles);
  const [liveProfileId, setLiveProfileId] = useState<string>(
    ownerSession?.vault.activeProfileId ||
      ownerSession?.redirect.activeProfileId ||
      initialProfiles[0]?.id ||
      ''
  );
  const [selectedId, setSelectedId] = useState<string>(
    ownerSession?.vault.activeProfileId || initialProfiles[0]?.id || ''
  );
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');
  const [deleteTarget, setDeleteTarget] = useState<DigitalProfile | null>(null);

  useEffect(() => {
    if (!ownerSession) return;
    setProfiles(initialProfiles);
    setLiveProfileId(
      ownerSession.vault.activeProfileId ||
        ownerSession.redirect.activeProfileId ||
        initialProfiles[0]?.id ||
        ''
    );
    setSelectedId(ownerSession.vault.activeProfileId || initialProfiles[0]?.id || '');
    setError('');
    setDeleteTarget(null);
  }, [ownerSession?.cardCode, initialProfiles]);

  if (!ownerAuthReady) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-[#F8FAFC] text-sm text-slate-500">
        Restoring your session...
      </div>
    );
  }

  if (!ownerSession) {
    return <Navigate to="/manage" replace />;
  }

  if (!isDigitalBusinessCard({ productTypeName: ownerSession.redirect.productTypeName })) {
    return <Navigate to="/customer/dashboard" replace />;
  }

  const selectedProfile =
    profiles.find((p) => p.id === selectedId) || profiles[0];

  const updateSelected = (patch: Partial<DigitalProfile>) => {
    if (!selectedProfile) return;
    setProfiles((prev) =>
      prev.map((p) =>
        p.id === selectedProfile.id
          ? { ...p, ...patch, updatedAt: new Date().toISOString() }
          : p
      )
    );
  };

  const persistAll = async (
    nextProfiles: DigitalProfile[],
    nextLiveId: string,
    successMessage: string
  ) => {
    setError('');
    setSaving(true);
    try {
      const res = await saveOwnerProfiles({
        cardCode: ownerSession.cardCode,
        credentialHash: ownerSession.credentialHash,
        profiles: nextProfiles,
        activeProfileId: nextLiveId,
      });
      if (!res.success || !res.vault || !res.redirect) {
        setError(res.error || 'Could not save your profiles.');
        return;
      }
      setProfiles(res.vault.profiles || nextProfiles);
      setLiveProfileId(res.vault.activeProfileId || nextLiveId);
      updateActiveOwnerCard({
        ...ownerSession,
        vault: res.vault,
        redirect: res.redirect,
      });
      notify(successMessage, 'success');
    } catch {
      setError('Unable to save profile changes right now. Please try again.');
    } finally {
      setSaving(false);
    }
  };

  const handleSaveSelected = async (setLive = false) => {
    if (!selectedProfile) return;
    const check = validateDigitalProfile(selectedProfile, {
      cardCode: ownerSession.cardCode,
      ownHosts: [window.location.host, window.location.hostname],
    });
    if (!check.valid || !check.normalized) {
      setError(check.error || 'Please fix the highlighted profile fields.');
      return;
    }
    const nextProfiles = profiles.map((p) =>
      p.id === selectedProfile.id ? check.normalized! : p
    );
    const nextLive = setLive ? selectedProfile.id : liveProfileId;
    await persistAll(
      nextProfiles,
      nextLive,
      setLive
        ? `"${check.normalized.profileLabel}" is now live on your card.`
        : 'Profile changes saved.'
    );
  };

  const handleAddProfile = () => {
    if (profiles.length >= MAX_PROFILES_PER_CARD) {
      setError(`You can create up to ${MAX_PROFILES_PER_CARD} profiles per card.`);
      return;
    }
    const defaultLabels = ['Work', 'Sales', 'Events', 'Personal', 'Portfolio', 'Support'];
    const label =
      defaultLabels.find((l) => !profiles.some((p) => p.profileLabel.toLowerCase() === l.toLowerCase())) ||
      `Profile ${profiles.length + 1}`;
    const created = createDefaultProfile({
      profileLabel: label,
      displayName: selectedProfile?.displayName || 'Your Name',
      role: '',
      company: selectedProfile?.company || '',
      mode: 'card',
      accentColor: PROFILE_ACCENT_PRESETS[profiles.length % PROFILE_ACCENT_PRESETS.length].value,
      sortOrder: profiles.length,
    });
    setProfiles((prev) => [...prev, created]);
    setSelectedId(created.id);
    setError('');
  };

  const handleDuplicate = (profile: DigitalProfile) => {
    if (profiles.length >= MAX_PROFILES_PER_CARD) {
      setError(`You can create up to ${MAX_PROFILES_PER_CARD} profiles per card.`);
      return;
    }
    const copy = duplicateProfile(profile, profiles.length);
    setProfiles((prev) => [...prev, copy]);
    setSelectedId(copy.id);
    notify(`Duplicated "${profile.profileLabel}". Click Save to publish.`, 'success');
  };

  const handleMove = (profileId: string, direction: 'up' | 'down') => {
    setProfiles((prev) => reorderProfiles(prev, profileId, direction));
  };

  const handleConfirmDelete = async () => {
    if (!deleteTarget) return;
    const outcome = removeProfile(profiles, liveProfileId, deleteTarget.id);
    if (outcome.error) {
      setError(outcome.error);
      setDeleteTarget(null);
      return;
    }
    setDeleteTarget(null);
    setSelectedId(
      selectedId === deleteTarget.id ? outcome.profiles[0].id : selectedId
    );
    await persistAll(outcome.profiles, outcome.activeProfileId, 'Profile removed.');
  };

  const handleSetLive = async (profileId: string) => {
    const target = profiles.find((p) => p.id === profileId);
    if (!target) return;
    const check = validateDigitalProfile(target, {
      cardCode: ownerSession.cardCode,
      ownHosts: [window.location.host, window.location.hostname],
    });
    if (!check.valid) {
      setSelectedId(profileId);
      setError(check.error || 'Complete this profile before setting it live.');
      return;
    }
    await persistAll(
      profiles,
      profileId,
      `"${target.profileLabel}" is now live when visitors tap or scan.`
    );
  };

  const handleAddLink = () => {
    if (!selectedProfile) return;
    if (selectedProfile.links.length >= MAX_LINKS_PER_PROFILE) {
      setError(`Maximum ${MAX_LINKS_PER_PROFILE} links per profile.`);
      return;
    }
    const nextLink: ProfileLink = {
      id: makeLinkId(),
      platform: 'instagram',
      label: 'Instagram',
      url: '',
    };
    updateSelected({ links: [...selectedProfile.links, nextLink] });
  };

  const handleUpdateLink = (linkId: string, patch: Partial<ProfileLink>) => {
    if (!selectedProfile) return;
    updateSelected({
      links: selectedProfile.links.map((l) => (l.id === linkId ? { ...l, ...patch } : l)),
    });
  };

  const handleMoveLink = (linkId: string, dir: 'up' | 'down') => {
    if (!selectedProfile) return;
    const list = [...selectedProfile.links];
    const idx = list.findIndex((l) => l.id === linkId);
    if (idx === -1) return;
    const swapIdx = dir === 'up' ? idx - 1 : idx + 1;
    if (swapIdx < 0 || swapIdx >= list.length) return;
    [list[idx], list[swapIdx]] = [list[swapIdx], list[idx]];
    updateSelected({ links: list });
  };

  const handleDeleteLink = (linkId: string) => {
    if (!selectedProfile) return;
    updateSelected({ links: selectedProfile.links.filter((l) => l.id !== linkId) });
  };

  return (
    <CustomerShell activeTab="profiles">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 mb-6">
        <div>
          <h1 className="text-2xl font-bold tracking-[-0.02em]">Digital Card Profiles</h1>
          <p className="text-sm text-slate-600">
            Create multiple profiles (Work, Sales, Events) and choose which one goes live when
            someone scans or taps your card.
          </p>
        </div>
        <div className="flex items-center gap-2.5">
          <a
            href={`/c/${ownerSession.cardCode}`}
            target="_blank"
            rel="noopener noreferrer"
            className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg border border-slate-300 bg-white text-slate-700 text-sm font-medium hover:bg-slate-50 whitespace-nowrap"
          >
            Preview live
            <ExternalLink className="w-3.5 h-3.5" aria-hidden="true" />
          </a>
          <button
            type="button"
            onClick={handleAddProfile}
            className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg bg-[#2563EB] text-white text-sm font-medium hover:bg-[#1D4ED8] cursor-pointer whitespace-nowrap"
          >
            <Plus className="w-4 h-4" aria-hidden="true" />
            New Profile
          </button>
        </div>
      </div>

      {/* Profile Switcher Rail */}
      <div className="grid sm:grid-cols-2 lg:grid-cols-3 gap-3 mb-7">
        {profiles.map((p, idx) => {
          const isLive = p.id === liveProfileId;
          const isSelected = p.id === selectedProfile?.id;
          return (
            <div
              key={p.id}
              onClick={() => {
                setSelectedId(p.id);
                setError('');
              }}
              className={`rounded-xl border p-4 cursor-pointer transition-all bg-white ${
                isSelected
                  ? 'border-[#2563EB] ring-2 ring-[#2563EB]/15'
                  : 'border-slate-200 hover:border-slate-300'
              }`}
            >
              <div className="flex items-start justify-between gap-2 mb-2">
                <div className="min-w-0">
                  <div className="flex items-center gap-2">
                    <span className="font-semibold text-sm text-[#0F172A] truncate">
                      {p.profileLabel}
                    </span>
                    {isLive && (
                      <span className="inline-flex items-center gap-1 text-[11px] font-medium text-emerald-700 bg-emerald-50 border border-emerald-200 rounded-full px-2 py-0.5 shrink-0">
                        <Radio className="w-3 h-3" aria-hidden="true" />
                        Live
                      </span>
                    )}
                  </div>
                  <div className="text-xs text-slate-500 truncate mt-0.5">
                    {p.displayName} · {p.mode === 'card' ? 'Smart Card' : 'Direct Redirect'}
                  </div>
                </div>
              </div>

              <div
                className="flex items-center flex-wrap gap-1.5 pt-2 border-t border-slate-100"
                onClick={(e) => e.stopPropagation()}
              >
                {!isLive && (
                  <button
                    type="button"
                    disabled={saving}
                    onClick={() => handleSetLive(p.id)}
                    className="inline-flex items-center gap-1 text-xs font-medium text-emerald-700 hover:bg-emerald-50 px-2 py-1 rounded cursor-pointer"
                  >
                    <CheckCircle2 className="w-3.5 h-3.5" aria-hidden="true" />
                    Set live
                  </button>
                )}
                <button
                  type="button"
                  aria-label="Move profile up"
                  disabled={idx === 0}
                  onClick={() => handleMove(p.id, 'up')}
                  className="p-1 text-slate-500 hover:text-slate-900 disabled:opacity-30 cursor-pointer"
                >
                  <ArrowUp className="w-3.5 h-3.5" />
                </button>
                <button
                  type="button"
                  aria-label="Move profile down"
                  disabled={idx === profiles.length - 1}
                  onClick={() => handleMove(p.id, 'down')}
                  className="p-1 text-slate-500 hover:text-slate-900 disabled:opacity-30 cursor-pointer"
                >
                  <ArrowDown className="w-3.5 h-3.5" />
                </button>
                <button
                  type="button"
                  aria-label="Duplicate profile"
                  onClick={() => handleDuplicate(p)}
                  className="p-1 text-slate-500 hover:text-slate-900 cursor-pointer"
                >
                  <Copy className="w-3.5 h-3.5" />
                </button>
                {profiles.length > 1 && (
                  <button
                    type="button"
                    aria-label="Delete profile"
                    onClick={() => setDeleteTarget(p)}
                    className="p-1 text-slate-400 hover:text-red-600 cursor-pointer ml-auto"
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                  </button>
                )}
              </div>
            </div>
          );
        })}
      </div>

      {/* Editor + Live Mobile Preview */}
      {selectedProfile && (
        <div className="grid lg:grid-cols-[1fr_340px] gap-6 items-start">
          <div className="bg-white border border-slate-200 rounded-2xl p-6 space-y-5">
            <div className="flex flex-wrap items-center justify-between gap-2 pb-4 border-b border-slate-100">
              <div>
                <h2 className="text-base font-semibold text-[#0F172A]">
                  Edit “{selectedProfile.profileLabel}”
                </h2>
                <p className="text-xs text-slate-500">
                  {selectedProfile.id === liveProfileId
                    ? 'This profile is currently live for visitors.'
                    : 'Draft profile — save changes or set it live anytime.'}
                </p>
              </div>
            </div>

            {/* Mode selector */}
            <div>
              <span className="block text-xs font-medium text-slate-600 mb-2">Tap / Scan Mode</span>
              <div className="grid sm:grid-cols-2 gap-2.5">
                <button
                  type="button"
                  onClick={() => updateSelected({ mode: 'card' })}
                  className={`p-3 rounded-xl border text-left transition-all cursor-pointer ${
                    selectedProfile.mode === 'card'
                      ? 'border-[#2563EB] bg-blue-50/70'
                      : 'border-slate-200 hover:border-slate-300'
                  }`}
                >
                  <div className="text-sm font-semibold text-[#0F172A]">WAVEit Smart Card</div>
                  <div className="text-xs text-slate-500 mt-0.5">
                    Show your glassmorphic profile, links & Save Contact button
                  </div>
                </button>
                <button
                  type="button"
                  onClick={() => updateSelected({ mode: 'redirect' })}
                  className={`p-3 rounded-xl border text-left transition-all cursor-pointer ${
                    selectedProfile.mode === 'redirect'
                      ? 'border-[#2563EB] bg-blue-50/70'
                      : 'border-slate-200 hover:border-slate-300'
                  }`}
                >
                  <div className="text-sm font-semibold text-[#0F172A]">Direct URL Redirect</div>
                  <div className="text-xs text-slate-500 mt-0.5">
                    Send visitors straight to one destination URL
                  </div>
                </button>
              </div>
            </div>

            <div className="grid sm:grid-cols-2 gap-4">
              <div>
                <label htmlFor="prf-label" className="block text-xs font-medium text-slate-600 mb-1">
                  Profile label (internal)
                </label>
                <input
                  id="prf-label"
                  value={selectedProfile.profileLabel}
                  onChange={(e) => updateSelected({ profileLabel: e.target.value })}
                  placeholder="Work, Sales, Events..."
                  className="w-full px-3.5 py-2.5 rounded-lg border border-slate-300 text-sm outline-none focus:border-[#2563EB]"
                />
              </div>
              <div>
                <label htmlFor="prf-name" className="block text-xs font-medium text-slate-600 mb-1">
                  Display name
                </label>
                <input
                  id="prf-name"
                  value={selectedProfile.displayName}
                  onChange={(e) => updateSelected({ displayName: e.target.value })}
                  placeholder="Alex Sharma"
                  className="w-full px-3.5 py-2.5 rounded-lg border border-slate-300 text-sm outline-none focus:border-[#2563EB]"
                />
              </div>
            </div>

            <div className="grid sm:grid-cols-3 gap-4">
              <div>
                <label htmlFor="prf-handle" className="block text-xs font-medium text-slate-600 mb-1">
                  Handle
                </label>
                <input
                  id="prf-handle"
                  value={selectedProfile.handle || ''}
                  onChange={(e) => updateSelected({ handle: e.target.value })}
                  placeholder="alexsharma"
                  className="w-full px-3.5 py-2.5 rounded-lg border border-slate-300 text-sm outline-none focus:border-[#2563EB]"
                />
              </div>
              <div>
                <label htmlFor="prf-role" className="block text-xs font-medium text-slate-600 mb-1">
                  Role / title
                </label>
                <input
                  id="prf-role"
                  value={selectedProfile.role || ''}
                  onChange={(e) => updateSelected({ role: e.target.value })}
                  placeholder="Founder"
                  className="w-full px-3.5 py-2.5 rounded-lg border border-slate-300 text-sm outline-none focus:border-[#2563EB]"
                />
              </div>
              <div>
                <label htmlFor="prf-company" className="block text-xs font-medium text-slate-600 mb-1">
                  Company
                </label>
                <input
                  id="prf-company"
                  value={selectedProfile.company || ''}
                  onChange={(e) => updateSelected({ company: e.target.value })}
                  placeholder="Stratova"
                  className="w-full px-3.5 py-2.5 rounded-lg border border-slate-300 text-sm outline-none focus:border-[#2563EB]"
                />
              </div>
            </div>

            <div>
              <label htmlFor="prf-bio" className="block text-xs font-medium text-slate-600 mb-1">
                Bio / summary
              </label>
              <textarea
                id="prf-bio"
                rows={2}
                maxLength={260}
                value={selectedProfile.bio || ''}
                onChange={(e) => updateSelected({ bio: e.target.value })}
                placeholder="One-line intro shown under your name"
                className="w-full px-3.5 py-2.5 rounded-lg border border-slate-300 text-sm outline-none focus:border-[#2563EB]"
              />
            </div>

            <div>
              <label htmlFor="prf-dest" className="block text-xs font-medium text-slate-600 mb-1">
                {selectedProfile.mode === 'redirect'
                  ? 'Destination URL (required for Redirect mode)'
                  : 'Primary website URL (optional)'}
              </label>
              <input
                id="prf-dest"
                type="text"
                inputMode="url"
                value={selectedProfile.destinationUrl || ''}
                onChange={(e) => updateSelected({ destinationUrl: e.target.value })}
                placeholder="https://example.com"
                className="w-full px-3.5 py-2.5 rounded-lg border border-slate-300 text-sm outline-none focus:border-[#2563EB]"
              />
            </div>

            <div className="grid sm:grid-cols-2 gap-4 items-start">
              <div>
                <label htmlFor="prf-avatar" className="block text-xs font-medium text-slate-600 mb-1">
                  Avatar photo URL (optional)
                </label>
                <input
                  id="prf-avatar"
                  type="url"
                  value={selectedProfile.avatarUrl || ''}
                  onChange={(e) => updateSelected({ avatarUrl: e.target.value })}
                  placeholder="https://..."
                  className="w-full px-3.5 py-2.5 rounded-lg border border-slate-300 text-sm outline-none focus:border-[#2563EB]"
                />
              </div>
              <div>
                <span className="block text-xs font-medium text-slate-600 mb-1.5">
                  Backdrop accent theme
                </span>
                <div className="flex flex-wrap gap-2">
                  {PROFILE_ACCENT_PRESETS.map((preset) => {
                    const active =
                      selectedProfile.accentColor.toUpperCase() === preset.value.toUpperCase();
                    const bgClass =
                      preset.value === '#2563EB'
                        ? 'bg-[#2563EB]'
                        : preset.value === '#0F172A'
                        ? 'bg-[#0F172A]'
                        : preset.value === '#7C3AED'
                        ? 'bg-[#7C3AED]'
                        : preset.value === '#059669'
                        ? 'bg-[#059669]'
                        : preset.value === '#E11D48'
                        ? 'bg-[#E11D48]'
                        : 'bg-[#D97706]';
                    return (
                      <button
                        key={preset.value}
                        type="button"
                        aria-label={preset.label}
                        title={preset.label}
                        onClick={() => updateSelected({ accentColor: preset.value })}
                        className={`w-8 h-8 rounded-full ${bgClass} cursor-pointer transition-transform ${
                          active ? 'ring-2 ring-offset-2 ring-slate-900 scale-105' : 'opacity-80 hover:opacity-100'
                        }`}
                      />
                    );
                  })}
                </div>
              </div>
            </div>

            <label className="inline-flex items-center gap-2 text-sm text-slate-700 cursor-pointer">
              <input
                type="checkbox"
                checked={Boolean(selectedProfile.verifiedBadge)}
                onChange={(e) => updateSelected({ verifiedBadge: e.target.checked })}
                className="rounded border-slate-300"
              />
              <BadgeCheck className="w-4 h-4 text-sky-500" aria-hidden="true" />
              Show verified badge next to display name
            </label>

            {/* Contact & Social Links Builder */}
            <div className="pt-4 border-t border-slate-100 space-y-3">
              <div className="flex items-center justify-between">
                <h3 className="text-sm font-semibold text-[#0F172A]">
                  Contact & social links ({selectedProfile.links.length}/{MAX_LINKS_PER_PROFILE})
                </h3>
                <button
                  type="button"
                  onClick={handleAddLink}
                  className="inline-flex items-center gap-1 text-xs font-medium text-[#2563EB] hover:underline cursor-pointer"
                >
                  <Plus className="w-3.5 h-3.5" aria-hidden="true" />
                  Add link
                </button>
              </div>

              {selectedProfile.links.length === 0 ? (
                <p className="text-xs text-slate-500 bg-slate-50 border border-dashed border-slate-200 rounded-lg p-4 text-center">
                  No links added yet. Click &ldquo;Add link&rdquo; to include Instagram, Facebook,
                  TikTok, WhatsApp, Email, Phone, or your Website.
                </p>
              ) : (
                <div className="space-y-2.5">
                  {selectedProfile.links.map((link, idx) => {
                    const meta = PROFILE_LINK_PLATFORMS.find((pl) => pl.id === link.platform);
                    return (
                      <div
                        key={link.id}
                        className="grid sm:grid-cols-[135px_120px_1fr_auto] gap-2 items-center bg-slate-50 border border-slate-200 rounded-xl p-2.5"
                      >
                        <select
                          aria-label="Platform"
                          value={link.platform}
                          onChange={(e) => {
                            const nextPlatform = e.target.value as ProfileLinkPlatform;
                            const nextMeta = PROFILE_LINK_PLATFORMS.find((pl) => pl.id === nextPlatform);
                            handleUpdateLink(link.id, {
                              platform: nextPlatform,
                              label: link.label || nextMeta?.label || 'Link',
                            });
                          }}
                          className="px-2.5 py-2 rounded-lg border border-slate-300 bg-white text-xs"
                        >
                          {PROFILE_LINK_PLATFORMS.map((pl) => (
                            <option key={pl.id} value={pl.id}>
                              {pl.label}
                            </option>
                          ))}
                        </select>
                        <input
                          aria-label="Link label"
                          value={link.label}
                          onChange={(e) => handleUpdateLink(link.id, { label: e.target.value })}
                          placeholder="Label"
                          className="px-2.5 py-2 rounded-lg border border-slate-300 bg-white text-xs"
                        />
                        <input
                          aria-label="Link URL or contact"
                          value={link.url}
                          onChange={(e) => handleUpdateLink(link.id, { url: e.target.value })}
                          placeholder={meta?.placeholder || 'https://...'}
                          className="px-2.5 py-2 rounded-lg border border-slate-300 bg-white text-xs"
                        />
                        <div className="flex items-center gap-0.5 justify-end">
                          <button
                            type="button"
                            aria-label="Move link up"
                            disabled={idx === 0}
                            onClick={() => handleMoveLink(link.id, 'up')}
                            className="p-1 text-slate-500 hover:text-slate-900 disabled:opacity-30 cursor-pointer"
                          >
                            <ArrowUp className="w-3.5 h-3.5" />
                          </button>
                          <button
                            type="button"
                            aria-label="Move link down"
                            disabled={idx === selectedProfile.links.length - 1}
                            onClick={() => handleMoveLink(link.id, 'down')}
                            className="p-1 text-slate-500 hover:text-slate-900 disabled:opacity-30 cursor-pointer"
                          >
                            <ArrowDown className="w-3.5 h-3.5" />
                          </button>
                          <button
                            type="button"
                            aria-label="Remove link"
                            onClick={() => handleDeleteLink(link.id)}
                            className="p-1 text-slate-400 hover:text-red-600 cursor-pointer"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                          </button>
                        </div>
                      </div>
                    );
                  })}
                </div>
              )}
            </div>

            {error && (
              <p role="alert" className="text-sm text-red-600 bg-red-50 border border-red-200 rounded-lg p-3">
                {error}
              </p>
            )}

            <div className="flex flex-wrap items-center gap-3 pt-2">
              <button
                type="button"
                disabled={saving}
                onClick={() => handleSaveSelected(false)}
                className="px-5 py-2.5 rounded-lg bg-[#0F172A] text-white text-sm font-medium hover:bg-slate-800 cursor-pointer disabled:opacity-60"
              >
                {saving ? 'Saving...' : 'Save Profile'}
              </button>
              {selectedProfile.id !== liveProfileId && (
                <button
                  type="button"
                  disabled={saving}
                  onClick={() => handleSaveSelected(true)}
                  className="inline-flex items-center gap-1.5 px-5 py-2.5 rounded-lg bg-[#2563EB] text-white text-sm font-medium hover:bg-[#1D4ED8] cursor-pointer disabled:opacity-60"
                >
                  <Radio className="w-4 h-4" aria-hidden="true" />
                  Save &amp; Set Live
                </button>
              )}
            </div>
          </div>

          {/* Live Phone Preview */}
          <div className="lg:sticky lg:top-6 space-y-2.5">
            <div className="flex items-center justify-between text-xs text-slate-500 px-1">
              <span className="font-medium">Live card preview</span>
              <span>{selectedProfile.mode === 'card' ? 'Smart Card' : 'Redirect Mode'}</span>
            </div>
            <div className="rounded-[34px] border-[6px] border-slate-900 bg-slate-900 shadow-2xl overflow-hidden">
              <DigitalProfileCardView
                profile={selectedProfile}
                scanCount={ownerSession.redirect.scanCount ?? 0}
                preview
              />
            </div>
          </div>
        </div>
      )}

      <ConfirmDialog
        open={Boolean(deleteTarget)}
        title="Delete profile?"
        description={`Remove "${deleteTarget?.profileLabel || ''}" from your Digital Business Card?`}
        confirmLabel="Delete profile"
        danger
        busy={saving}
        onConfirm={handleConfirmDelete}
        onCancel={() => setDeleteTarget(null)}
      />
    </CustomerShell>
  );
}
