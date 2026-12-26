import React, { useEffect, useState } from 'react';
import { Link, Navigate, useNavigate } from 'react-router-dom';
import { ExternalLink, LogOut } from 'lucide-react';
import { BrandMark } from '../components/BrandMark';
import { StatusText } from '../components/StatusText';
import { ConfirmDialog } from '../components/ConfirmDialog';
import { useAuth } from '../components/AuthContext';
import { useToast } from '../components/ToastContext';
import { changeOwnerPassword, updateOwnerDestination } from '../services/waveitApi';
import { isSafeDisplayHref, validateDestinationUrl } from '../utils/urlValidator';
import { isDigitalBusinessCard } from '../utils/digitalProfile';

export function CustomerShell({
  activeTab,
  children,
}: {
  activeTab: 'dashboard' | 'profiles' | 'destination' | 'analytics' | 'security';
  children: React.ReactNode;
}) {
  const { ownerSession, ownerAuthReady, ownerCards, switchOwnerCard, signOutOwner } = useAuth();
  const navigate = useNavigate();

  if (!ownerAuthReady) {
    return (
      <div className="min-h-screen bg-[#F8FAFC] flex items-center justify-center text-sm text-slate-500">
        Restoring your session...
      </div>
    );
  }

  if (!ownerSession) {
    return <Navigate to="/manage" replace />;
  }

  const handleLogout = () => {
    signOutOwner();
    navigate('/manage');
  };

  const isDigitalCard = isDigitalBusinessCard({
    productTypeName: ownerSession.redirect.productTypeName,
  });

  const tabs: Array<{ id: typeof activeTab; label: string; to: string }> = [
    { id: 'dashboard', label: 'Overview', to: '/customer/dashboard' },
    ...(isDigitalCard ? [{ id: 'profiles' as const, label: 'Profiles', to: '/customer/profiles' }] : []),
    { id: 'destination', label: 'Destination', to: '/customer/destination' },
    { id: 'analytics', label: 'Activity', to: '/customer/analytics' },
    { id: 'security', label: 'Security', to: '/customer/security' },
  ];

  return (
    <div className="min-h-screen bg-[#F8FAFC] text-[#0F172A]">
      <header className="bg-white border-b border-slate-200">
        <div className="max-w-[960px] mx-auto px-6 h-16 flex items-center justify-between gap-4">
          <div className="flex items-center gap-6 min-w-0">
            <Link to="/customer/dashboard" className="shrink-0">
              <BrandMark />
            </Link>
            <nav className="hidden sm:flex items-center gap-5 text-sm font-medium">
              {tabs.map((t) => (
                <Link
                  key={t.id}
                  to={t.to}
                  className={`whitespace-nowrap transition-colors ${
                    activeTab === t.id
                      ? 'text-[#2563EB]'
                      : 'text-slate-600 hover:text-slate-900'
                  }`}
                >
                  {t.label}
                </Link>
              ))}
            </nav>
          </div>

          <div className="flex items-center gap-3 shrink-0">
            {ownerCards.length > 1 && (
              <select
                aria-label="Switch active product"
                value={ownerSession.cardCode}
                onChange={(e) => {
                  const nextCode = e.target.value;
                  switchOwnerCard(nextCode);
                  const nextCard = ownerCards.find((c) => c.cardCode === nextCode);
                  if (
                    activeTab === 'profiles' &&
                    nextCard &&
                    !isDigitalBusinessCard({ productTypeName: nextCard.redirect.productTypeName })
                  ) {
                    navigate('/customer/dashboard');
                  }
                }}
                className="max-w-[190px] sm:max-w-[230px] px-2.5 py-1.5 rounded-lg border border-slate-300 bg-slate-50 text-xs font-medium text-slate-800 outline-none focus:border-[#2563EB] focus:ring-2 focus:ring-[#2563EB]/20 cursor-pointer"
              >
                {ownerCards.map((c) => (
                  <option key={c.cardCode} value={c.cardCode}>
                    {c.cardCode} · {c.redirect.productTypeName}
                  </option>
                ))}
              </select>
            )}
            <button
              type="button"
              onClick={handleLogout}
              className="inline-flex items-center gap-1.5 text-sm font-medium text-slate-600 hover:text-slate-900 cursor-pointer whitespace-nowrap"
            >
              <LogOut className="w-4 h-4" aria-hidden="true" />
              Logout
            </button>
          </div>
        </div>
        <div className="sm:hidden flex items-center gap-4 px-6 pb-3 overflow-x-auto text-sm font-medium">
          {tabs.map((t) => (
            <Link
              key={t.id}
              to={t.to}
              className={`whitespace-nowrap pb-1 border-b-2 ${
                activeTab === t.id
                  ? 'border-[#2563EB] text-[#2563EB]'
                  : 'border-transparent text-slate-600'
              }`}
            >
              {t.label}
            </Link>
          ))}
        </div>
      </header>

      <main className="max-w-[960px] mx-auto px-6 py-8">{children}</main>
    </div>
  );
}

export function CustomerDashboardPage() {
  const { ownerSession, ownerAuthReady } = useAuth();

  if (!ownerAuthReady) {
    return (
      <div className="min-h-screen bg-[#F8FAFC] flex items-center justify-center text-sm text-slate-500">
        Restoring your session...
      </div>
    );
  }

  if (!ownerSession) return <Navigate to="/manage" replace />;
  const { cardCode, vault, redirect } = ownerSession;
  const safeDest = isSafeDisplayHref(redirect.destinationUrl);
  const isDigitalCard = isDigitalBusinessCard({
    productTypeName: redirect.productTypeName,
  });
  const activeProfile = isDigitalCard
    ? vault.profiles?.find((p) => p.id === (vault.activeProfileId || redirect.activeProfileId)) ||
      vault.profiles?.[0]
    : undefined;

  return (
    <CustomerShell activeTab="dashboard">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 mb-8">
        <div>
          <div className="flex items-center gap-3 mb-1">
            <h1 className="text-2xl font-bold tracking-[-0.02em] font-mono">{cardCode}</h1>
            <StatusText status={redirect.cardStatus} />
          </div>
          <p className="text-sm text-slate-600">
            {redirect.productTypeName} · Activated{' '}
            {redirect.activatedAt
              ? new Date(redirect.activatedAt).toLocaleDateString()
              : '—'}
          </p>
        </div>
        <div className="flex items-center gap-2.5">
          {isDigitalCard ? (
            <Link
              to="/customer/profiles"
              className="px-4 py-2 rounded-lg bg-[#2563EB] text-white text-sm font-medium hover:bg-[#1D4ED8] whitespace-nowrap"
            >
              Manage Profiles
            </Link>
          ) : (
            <Link
              to="/customer/destination"
              className="px-4 py-2 rounded-lg bg-[#2563EB] text-white text-sm font-medium hover:bg-[#1D4ED8] whitespace-nowrap"
            >
              Edit Destination
            </Link>
          )}
          {(isDigitalCard && redirect.activeProfileMode === 'card') ? (
            <a
              href={`/c/${cardCode}`}
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg border border-slate-300 bg-white text-slate-800 text-sm font-medium hover:bg-slate-50 whitespace-nowrap"
            >
              Preview Card
              <ExternalLink className="w-3.5 h-3.5" aria-hidden="true" />
            </a>
          ) : safeDest ? (
            <a
              href={safeDest}
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg border border-slate-300 bg-white text-slate-800 text-sm font-medium hover:bg-slate-50 whitespace-nowrap"
            >
              Test
              <ExternalLink className="w-3.5 h-3.5" aria-hidden="true" />
            </a>
          ) : null}
        </div>
      </div>

      <div className="grid md:grid-cols-3 gap-6 mb-8">
        <div className="bg-white border border-slate-200 rounded-xl p-6">
          <div className="text-xs text-slate-500 mb-1">Total scans</div>
          <div className="text-3xl font-bold tabular-nums text-[#0F172A]">
            {redirect.scanCount ?? 0}
          </div>
        </div>
        <div className="bg-white border border-slate-200 rounded-xl p-6">
          <div className="text-xs text-slate-500 mb-1">
            {isDigitalCard ? 'Saved profiles' : 'Destination updates'}
          </div>
          <div className="text-3xl font-bold tabular-nums text-[#0F172A]">
            {isDigitalCard
              ? Math.max(1, vault.profiles?.length ?? 1)
              : Math.max(0, (vault.history?.length ?? 1) - 1)}
          </div>
        </div>
        <div className="bg-white border border-slate-200 rounded-xl p-6">
          <div className="text-xs text-slate-500 mb-1">Last updated</div>
          <div className="text-lg font-semibold tabular-nums text-[#0F172A] mt-1">
            {redirect.lastDestinationUpdateAt
              ? new Date(redirect.lastDestinationUpdateAt).toLocaleDateString()
              : '—'}
          </div>
        </div>
      </div>

      {isDigitalCard && (
        <div className="bg-white border border-slate-200 rounded-xl p-6 mb-6 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div className="space-y-1">
            <h2 className="text-sm font-semibold text-[#0F172A]">Active Digital Profile</h2>
            <p className="text-sm text-slate-700">
              {activeProfile ? (
                <>
                  <strong>{activeProfile.profileLabel}</strong> · {activeProfile.displayName} (
                  {activeProfile.mode === 'card' ? 'Smart Card' : 'Direct Redirect'})
                </>
              ) : (
                'Configure your Work, Sales, or Event profiles to customize what visitors see.'
              )}
            </p>
          </div>
          <Link
            to="/customer/profiles"
            className="inline-flex items-center justify-center px-4 py-2 rounded-lg border border-slate-300 text-slate-800 text-sm font-medium hover:bg-slate-50 whitespace-nowrap"
          >
            Switch or Edit Profiles
          </Link>
        </div>
      )}

      <div className="bg-white border border-slate-200 rounded-xl p-6 space-y-2">
        <h2 className="text-sm font-semibold text-[#0F172A]">Current destination URL</h2>
        <p className="text-sm text-slate-700 break-all bg-slate-50 border border-slate-200 rounded-lg px-3.5 py-2.5">
          {redirect.destinationUrl ||
            (redirect.activeProfileMode === 'card'
              ? 'Serving your active Digital Business Card profile'
              : 'Not configured')}
        </p>
        <p className="text-xs text-slate-500 pt-1">
          Changes take effect immediately whenever someone scans or taps your physical WAVEit
          product.
        </p>
      </div>
    </CustomerShell>
  );
}

export function CustomerDestinationPage() {
  const { ownerSession, ownerAuthReady, updateActiveOwnerCard } = useAuth();
  const { notify } = useToast();
  const [newUrl, setNewUrl] = useState(ownerSession?.redirect.destinationUrl || '');
  const [confirmOpen, setConfirmOpen] = useState(false);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');

  useEffect(() => {
    setNewUrl(ownerSession?.redirect.destinationUrl || '');
    setError('');
    setConfirmOpen(false);
  }, [ownerSession?.cardCode, ownerSession?.redirect.destinationUrl]);

  if (!ownerAuthReady) {
    return (
      <div className="min-h-screen bg-[#F8FAFC] flex items-center justify-center text-sm text-slate-500">
        Restoring your session...
      </div>
    );
  }

  if (!ownerSession) return <Navigate to="/manage" replace />;

  const handleRequestSave = (e: React.FormEvent) => {
    e.preventDefault();
    const check = validateDestinationUrl(newUrl, {
      cardCode: ownerSession.cardCode,
      ownHosts: [window.location.host, window.location.hostname],
    });
    if (!check.valid) {
      setError(check.error || 'Invalid URL.');
      return;
    }
    setError('');
    setConfirmOpen(true);
  };

  const handleConfirmSave = async () => {
    setSaving(true);
    try {
      const res = await updateOwnerDestination({
        cardCode: ownerSession.cardCode,
        credentialHash: ownerSession.credentialHash,
        newDestinationUrl: newUrl,
      });
      if (!res.success || !res.vault || !res.redirect) {
        setError(res.error || 'Failed to update destination.');
        setConfirmOpen(false);
        return;
      }
      updateActiveOwnerCard({
        ...ownerSession,
        vault: res.vault,
        redirect: res.redirect,
      });
      setConfirmOpen(false);
      notify('Destination updated. Future scans now open the new link.', 'success');
    } catch {
      setError('Could not save your new destination. Please try again.');
      setConfirmOpen(false);
    } finally {
      setSaving(false);
    }
  };

  return (
    <CustomerShell activeTab="destination">
      <div className="max-w-xl">
        <h1 className="text-2xl font-bold tracking-[-0.02em] mb-2">Edit destination URL</h1>
        <p className="text-sm text-slate-600 mb-6">
          Your printed QR code and programmed NFC chip stay exactly the same. Changes take effect
          immediately on subsequent scans.
        </p>

        <form
          onSubmit={handleRequestSave}
          className="bg-white border border-slate-200 rounded-xl p-6 space-y-5"
        >
          <div>
            <div className="text-xs text-slate-500 mb-1">Current URL</div>
            <p className="text-sm text-slate-700 break-all bg-slate-50 border border-slate-200 rounded-lg px-3.5 py-2.5">
              {ownerSession.redirect.destinationUrl}
            </p>
          </div>

          <div>
            <label
              htmlFor="new-destination-url"
              className="block text-sm font-medium text-slate-800 mb-1.5"
            >
              New destination URL
            </label>
            <input
              id="new-destination-url"
              type="text"
              inputMode="url"
              required
              value={newUrl}
              onChange={(e) => setNewUrl(e.target.value)}
              placeholder="https://example.com"
              className="w-full px-3.5 py-3 rounded-lg border border-slate-300 text-sm text-slate-900 outline-none focus:border-[#2563EB] focus:ring-2 focus:ring-[#2563EB]/20"
            />
          </div>

          {error && (
            <p role="alert" className="text-sm text-red-600">
              {error}
            </p>
          )}

          <button
            type="submit"
            className="px-5 py-2.5 rounded-lg bg-[#2563EB] text-white text-sm font-medium hover:bg-[#1D4ED8] cursor-pointer"
          >
            Save new destination
          </button>
        </form>
      </div>

      <ConfirmDialog
        open={confirmOpen}
        title="Update product destination?"
        description={`Subsequent scans of ${ownerSession.cardCode} will immediately redirect to ${newUrl}. Your physical QR code and NFC chip do not need to be changed.`}
        confirmLabel="Update destination"
        busy={saving}
        onConfirm={handleConfirmSave}
        onCancel={() => setConfirmOpen(false)}
      />
    </CustomerShell>
  );
}

export function CustomerAnalyticsPage() {
  const { ownerSession, ownerAuthReady } = useAuth();
  if (!ownerAuthReady) {
    return (
      <div className="min-h-screen bg-[#F8FAFC] flex items-center justify-center text-sm text-slate-500">
        Restoring your session...
      </div>
    );
  }
  if (!ownerSession) return <Navigate to="/manage" replace />;

  const { vault, redirect } = ownerSession;
  const history = vault.history || [];

  return (
    <CustomerShell activeTab="analytics">
      <div className="mb-8">
        <h1 className="text-2xl font-bold tracking-[-0.02em] mb-1">Activity & history</h1>
        <p className="text-sm text-slate-600">
          Combined QR and NFC scans recorded for <span className="font-mono">{redirect.cardCode}</span>.
          Individual visitors are not fingerprinted or tracked by IP address.
        </p>
      </div>

      <div className="bg-white border border-slate-200 rounded-xl p-6 mb-6">
        <div className="text-xs text-slate-500 mb-1">Total recorded scan events</div>
        <div className="text-4xl font-bold tabular-nums text-[#0F172A]">
          {redirect.scanCount ?? 0}
        </div>
        <p className="text-xs text-slate-500 mt-2">
          {redirect.lastScannedAt
            ? `Last scanned: ${new Date(redirect.lastScannedAt).toLocaleString()}. `
            : ''}
          Updates live whenever your product is scanned. QR and NFC taps share the same permanent
          URL unless source-specific links are used.
        </p>
      </div>

      <div className="bg-white border border-slate-200 rounded-xl overflow-hidden">
        <div className="px-6 py-4 border-b border-slate-200">
          <h2 className="text-sm font-semibold text-[#0F172A]">Destination update history</h2>
        </div>
        {history.length === 0 ? (
          <div className="p-8 text-center text-sm text-slate-500">No changes recorded yet.</div>
        ) : (
          <div className="divide-y divide-slate-100">
            {history.map((item, idx) => (
              <div key={`${item.changedAt}-${idx}`} className="px-6 py-4 text-sm space-y-1">
                <div className="text-xs text-slate-500 tabular-nums">
                  {new Date(item.changedAt).toLocaleString()}
                </div>
                <div className="text-slate-900 break-all">{item.next}</div>
                {item.previous && (
                  <div className="text-xs text-slate-500 break-all">
                    Previous: {item.previous}
                  </div>
                )}
              </div>
            ))}
          </div>
        )}
      </div>
    </CustomerShell>
  );
}

export function CustomerSecurityPage() {
  const { ownerSession, ownerAuthReady, ownerCards, ownerEmail, ownerEmailKey, updateActiveOwnerCard } = useAuth();
  const { notify } = useToast();
  const [newPassword, setNewPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');

  if (!ownerAuthReady) {
    return (
      <div className="min-h-screen bg-[#F8FAFC] flex items-center justify-center text-sm text-slate-500">
        Restoring your session...
      </div>
    );
  }

  if (!ownerSession) return <Navigate to="/manage" replace />;

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    if (newPassword !== confirmPassword) {
      setError('New passwords do not match.');
      return;
    }
    setSaving(true);
    try {
      const res = await changeOwnerPassword({
        cardCode: ownerSession.cardCode,
        currentCredentialHash: ownerSession.credentialHash,
        newPassword,
        ownerEmail: ownerEmail || ownerSession.vault.ownerEmail || null,
        currentEmailKey: ownerEmailKey,
      });
      if (!res.success || !res.newCredentialHash || !res.vault) {
        setError(res.error || 'Could not change password.');
        return;
      }
      updateActiveOwnerCard(
        {
          ...ownerSession,
          credentialHash: res.newCredentialHash,
          vault: res.vault,
        },
        ownerCards.length <= 1 ? res.newEmailKey : undefined
      );
      setNewPassword('');
      setConfirmPassword('');
      notify(
        ownerCards.length > 1
          ? `Management password updated for ${ownerSession.cardCode}. Update your other products if you want them grouped under the same login.`
          : 'Management password updated.',
        'success'
      );
    } catch {
      setError('Unable to update password right now.');
    } finally {
      setSaving(false);
    }
  };

  return (
    <CustomerShell activeTab="security">
      <div className="max-w-lg space-y-6">
        <div>
          <h1 className="text-2xl font-bold tracking-[-0.02em] mb-1">Security settings</h1>
          <p className="text-sm text-slate-600">
            Update the password used to manage <span className="font-mono">{ownerSession.cardCode}</span>.
          </p>
        </div>

        <form
          onSubmit={handleSubmit}
          className="bg-white border border-slate-200 rounded-xl p-6 space-y-4"
        >
          <div>
            <label htmlFor="new-owner-pwd" className="block text-sm font-medium text-slate-700 mb-1.5">
              New password
            </label>
            <input
              id="new-owner-pwd"
              type="password"
              required
              minLength={8}
              value={newPassword}
              onChange={(e) => setNewPassword(e.target.value)}
              placeholder="Minimum 8 chars with letters and numbers"
              className="w-full px-3.5 py-2.5 rounded-lg border border-slate-300 text-sm outline-none focus:border-[#2563EB] focus:ring-2 focus:ring-[#2563EB]/20"
            />
          </div>
          <div>
            <label
              htmlFor="confirm-owner-pwd"
              className="block text-sm font-medium text-slate-700 mb-1.5"
            >
              Confirm new password
            </label>
            <input
              id="confirm-owner-pwd"
              type="password"
              required
              value={confirmPassword}
              onChange={(e) => setConfirmPassword(e.target.value)}
              className="w-full px-3.5 py-2.5 rounded-lg border border-slate-300 text-sm outline-none focus:border-[#2563EB] focus:ring-2 focus:ring-[#2563EB]/20"
            />
          </div>
          {error && (
            <p role="alert" className="text-sm text-red-600">
              {error}
            </p>
          )}
          <button
            type="submit"
            disabled={saving}
            className="px-5 py-2.5 rounded-lg bg-[#0F172A] text-white text-sm font-medium hover:bg-slate-800 cursor-pointer disabled:opacity-60"
          >
            {saving ? 'Updating...' : 'Change password'}
          </button>
        </form>

        <div className="bg-white border border-slate-200 rounded-xl p-6 text-sm space-y-2">
          <h2 className="font-semibold text-[#0F172A]">Password recovery</h2>
          <p className="text-slate-600 leading-relaxed">
            {ownerSession.vault.recoveryEmailMasked
              ? `Saved recovery hint: ${ownerSession.vault.recoveryEmailMasked}. Verified email recovery links require configuring an email provider in production.`
              : 'No recovery email is attached to this product. Contact WAVEit support with proof of purchase if you ever lose access.'}
          </p>
        </div>
      </div>
    </CustomerShell>
  );
}
