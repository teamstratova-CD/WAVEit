import React, { useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import { ArrowLeft, ExternalLink, Eye, EyeOff } from 'lucide-react';
import { PublicLayout } from '../components/PublicLayout';
import { ActivationSteps } from '../components/ActivationSteps';
import { useAuth } from '../components/AuthContext';
import { completeCardActivation } from '../services/waveitApi';
import { detectDestinationType, validateDestinationUrl } from '../utils/urlValidator';
import { normalizeCardCode } from '../utils/codes';

const DESTINATION_TYPES = [
  'Auto-detect',
  'Google Review',
  'Instagram',
  'WhatsApp',
  'Facebook',
  'Restaurant Menu',
  'Website',
  'LinkedIn',
  'TikTok',
  'YouTube',
];

export function ActivateSetupPage() {
  const { cardId } = useParams<{ cardId: string }>();
  const navigate = useNavigate();
  const { activationDraft, setActivationDraft, setActivationResult, setOwnerAuthSession } = useAuth();
  const code = normalizeCardCode(cardId || '');

  const [destinationUrl, setDestinationUrl] = useState('');
  const [destinationType, setDestinationType] = useState('Auto-detect');
  const [password, setPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [showPwd, setShowPwd] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState('');

  if (!activationDraft || activationDraft.cardCode !== code) {
    return (
      <PublicLayout minimal>
        <div className="max-w-md mx-auto px-6 py-16">
          <div className="bg-white border border-slate-200 rounded-2xl p-8 text-center space-y-4">
            <h1 className="text-xl font-semibold text-[#0F172A]">Verify your key first</h1>
            <p className="text-sm text-slate-600">
              For security, please enter your private activation key before setting up this
              product.
            </p>
            <Link
              to={`/activate/${code}`}
              className="inline-flex items-center justify-center px-5 py-2.5 rounded-lg bg-[#2563EB] text-white text-sm font-medium hover:bg-[#1D4ED8]"
            >
              Enter activation key
            </Link>
          </div>
        </div>
      </PublicLayout>
    );
  }

  if (!activationDraft.customerDetails) {
    return (
      <PublicLayout minimal>
        <div className="max-w-md mx-auto px-6 py-16">
          <div className="bg-white border border-slate-200 rounded-2xl p-8 text-center space-y-4">
            <h1 className="text-xl font-semibold text-[#0F172A]">Complete your details first</h1>
            <p className="text-sm text-slate-600">
              Please register your Full Name, Email, and Phone Number before configuring your
              destination URL.
            </p>
            <Link
              to={`/activate/${code}/details`}
              className="inline-flex items-center justify-center px-5 py-2.5 rounded-lg bg-[#2563EB] text-white text-sm font-medium hover:bg-[#1D4ED8]"
            >
              Enter your details
            </Link>
          </div>
        </div>
      </PublicLayout>
    );
  }

  const customerDetails = activationDraft.customerDetails;

  const previewCheck = destinationUrl.trim()
    ? validateDestinationUrl(destinationUrl, {
        cardCode: code,
        ownHosts: [window.location.host, window.location.hostname],
      })
    : null;
  const detectedType =
    destinationType === 'Auto-detect' && previewCheck?.valid
      ? detectDestinationType(previewCheck.normalizedUrl)
      : destinationType !== 'Auto-detect'
      ? destinationType
      : '';

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    if (password !== confirmPassword) {
      setError('Passwords do not match.');
      return;
    }

    setSubmitting(true);
    try {
      const res = await completeCardActivation({
        cardCode: code,
        keyHash: activationDraft.keyHash,
        destinationUrl,
        destinationType: detectedType || 'Website',
        password,
        customerDetails,
        recoveryEmail: customerDetails.email,
      });

      if (!res.success || !res.vault || !res.credentialHash) {
        setError(res.error || 'Could not activate this product. Please review your details.');
        return;
      }

      setActivationResult({
        cardCode: code,
        destinationUrl: res.vault.destinationUrl,
        permanentUrl: activationDraft.permanentUrl,
      });
      const newCardSession = {
        cardCode: code,
        credentialHash: res.credentialHash,
        vault: res.vault,
        redirect: {
          cardCode: code,
          cardStatus: 'active' as const,
          destinationUrl: res.vault.destinationUrl,
          destinationType: res.vault.destinationType,
          productTypeName: activationDraft.productTypeName,
          permanentUrl: activationDraft.permanentUrl,
          scanCount: 0,
          activatedAt: res.vault.activatedAt,
          lastDestinationUpdateAt: res.vault.lastDestinationUpdateAt,
          updatedAt: res.vault.updatedAt,
        },
      };
      setOwnerAuthSession({
        ownerEmail: res.ownerEmail || customerDetails.email.trim().toLowerCase(),
        emailKey: res.emailKey || '',
        cards: [newCardSession],
        activeCardCode: code,
      });
      setActivationDraft(null);
      navigate(`/activate/${code}/success`, { replace: true });
    } catch {
      setError('An unexpected error occurred during activation. Please try again.');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <PublicLayout minimal>
      <div className="max-w-lg mx-auto px-6 py-10 sm:py-16">
        <div className="bg-white border border-slate-200 rounded-2xl p-7 sm:p-8">
          <div className="text-xs text-slate-500 mb-3 flex items-center gap-2">
            <span className="font-mono font-medium text-slate-900">{code}</span>
            <span aria-hidden="true">·</span>
            <span>{activationDraft.productTypeName}</span>
          </div>

          <ActivationSteps current={3} />

          <h1 className="text-2xl font-bold tracking-[-0.02em] text-[#0F172A] mb-1.5">
            Set your destination URL
          </h1>
          <p className="text-sm text-slate-600 mb-6">
            Step 3 of 3: Enter the link you want visitors to open when they scan or tap this
            product.
          </p>

          <form onSubmit={handleSubmit} className="space-y-5">
            <div>
              <label htmlFor="dest-url" className="block text-sm font-medium text-slate-800 mb-1.5">
                Destination URL
              </label>
              <input
                id="dest-url"
                type="text"
                inputMode="url"
                required
                value={destinationUrl}
                onChange={(e) => setDestinationUrl(e.target.value)}
                placeholder="https://g.page/r/your-business/review"
                className="w-full px-3.5 py-3 rounded-lg border border-slate-300 text-sm text-slate-900 placeholder:text-slate-400 focus:border-[#2563EB] focus:ring-2 focus:ring-[#2563EB]/20 outline-none"
              />
              {previewCheck?.valid && (
                <div className="mt-2 flex items-center justify-between gap-2 text-xs text-slate-600 bg-slate-50 border border-slate-200 rounded-lg px-3 py-2">
                  <span className="truncate">
                    Preview: <strong className="text-slate-900">{detectedType}</strong> ·{' '}
                    {previewCheck.normalizedUrl}
                  </span>
                  <a
                    href={previewCheck.normalizedUrl}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="inline-flex items-center gap-1 text-[#2563EB] hover:underline shrink-0"
                  >
                    Test <ExternalLink className="w-3 h-3" aria-hidden="true" />
                  </a>
                </div>
              )}
              {previewCheck && !previewCheck.valid && (
                <p className="mt-1.5 text-xs text-red-600">{previewCheck.error}</p>
              )}
            </div>

            <div>
              <label htmlFor="dest-type" className="block text-sm font-medium text-slate-700 mb-1.5">
                Destination type (optional)
              </label>
              <select
                id="dest-type"
                value={destinationType}
                onChange={(e) => setDestinationType(e.target.value)}
                className="w-full px-3.5 py-2.5 rounded-lg border border-slate-300 bg-white text-sm text-slate-900 focus:border-[#2563EB] focus:ring-2 focus:ring-[#2563EB]/20 outline-none"
              >
                {DESTINATION_TYPES.map((t) => (
                  <option key={t} value={t}>
                    {t}
                  </option>
                ))}
              </select>
            </div>

            <div className="pt-4 border-t border-slate-200 space-y-4">
              <p className="text-xs text-slate-600 leading-relaxed">
                Create a management password so you can change this destination anytime without
                needing a separate account.
              </p>

              <div>
                <label htmlFor="mgmt-pwd" className="block text-sm font-medium text-slate-800 mb-1.5">
                  Management password
                </label>
                <div className="relative">
                  <input
                    id="mgmt-pwd"
                    type={showPwd ? 'text' : 'password'}
                    required
                    minLength={8}
                    value={password}
                    onChange={(e) => setPassword(e.target.value)}
                    placeholder="At least 8 chars with letters & numbers"
                    className="w-full px-3.5 py-2.5 pr-10 rounded-lg border border-slate-300 text-sm text-slate-900 outline-none focus:border-[#2563EB] focus:ring-2 focus:ring-[#2563EB]/20"
                  />
                  <button
                    type="button"
                    aria-label={showPwd ? 'Hide password' : 'Show password'}
                    onClick={() => setShowPwd((v) => !v)}
                    className="absolute right-3 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-600 cursor-pointer"
                  >
                    {showPwd ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                  </button>
                </div>
              </div>

              <div>
                <label
                  htmlFor="mgmt-pwd-confirm"
                  className="block text-sm font-medium text-slate-800 mb-1.5"
                >
                  Confirm password
                </label>
                <input
                  id="mgmt-pwd-confirm"
                  type={showPwd ? 'text' : 'password'}
                  required
                  value={confirmPassword}
                  onChange={(e) => setConfirmPassword(e.target.value)}
                  className="w-full px-3.5 py-2.5 rounded-lg border border-slate-300 text-sm text-slate-900 outline-none focus:border-[#2563EB] focus:ring-2 focus:ring-[#2563EB]/20"
                />
              </div>

              <p className="text-xs text-slate-500">
                Linked email: <strong className="text-slate-700">{customerDetails.email}</strong>
              </p>
            </div>

            {error && (
              <p role="alert" className="text-sm text-red-600 bg-red-50 border border-red-200 rounded-lg p-3">
                {error}
              </p>
            )}

            <div className="flex items-center gap-3">
              <Link
                to={`/activate/${code}/details`}
                className="inline-flex items-center justify-center gap-1.5 px-4 py-3 rounded-lg border border-slate-300 text-slate-700 text-sm font-medium hover:bg-slate-50"
              >
                <ArrowLeft className="w-4 h-4" aria-hidden="true" />
                Back
              </Link>
              <button
                type="submit"
                disabled={submitting}
                className="flex-1 py-3 rounded-lg bg-[#2563EB] text-white text-sm font-medium hover:bg-[#1D4ED8] transition-colors cursor-pointer disabled:opacity-60"
              >
                {submitting ? 'Activating product...' : 'Save and Activate'}
              </button>
            </div>
          </form>
        </div>
      </div>
    </PublicLayout>
  );
}
