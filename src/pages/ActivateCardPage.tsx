import React, { useEffect, useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import { KeyRound, ArrowRight } from 'lucide-react';
import { PublicLayout } from '../components/PublicLayout';
import { ActivationSteps } from '../components/ActivationSteps';
import { useAuth } from '../components/AuthContext';
import { getPublicRedirect, verifyActivationKey } from '../services/waveitApi';
import { normalizeCardCode } from '../utils/codes';

export function ActivateCardPage() {
  const { cardId } = useParams<{ cardId: string }>();
  const navigate = useNavigate();
  const { setActivationDraft } = useAuth();
  const code = normalizeCardCode(cardId || '');

  const [productName, setProductName] = useState('WAVEit Smart Product');
  const [statusError, setStatusError] = useState('');
  const [loading, setLoading] = useState(true);
  const [activationKey, setActivationKey] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState('');
  const [attempts, setAttempts] = useState(0);
  const [cooldownUntil, setCooldownUntil] = useState<number>(0);

  useEffect(() => {
    setLoading(true);
    setStatusError('');
    getPublicRedirect(code)
      .then((card) => {
        if (!card) {
          setStatusError('This WAVEit product could not be found.');
        } else if (card.cardStatus === 'active') {
          setStatusError('This product is already activated. Sign in to Manage My Product to edit your link.');
        } else if (card.cardStatus === 'suspended') {
          setStatusError('This WAVEit product is temporarily unavailable.');
        } else if (card.cardStatus === 'retired') {
          setStatusError('This WAVEit product has been retired.');
        } else {
          setProductName(card.productTypeName || 'WAVEit Smart Product');
        }
      })
      .catch(() => setStatusError('Unable to check product status. Please try again.'))
      .finally(() => setLoading(false));
  }, [code]);

  const handleVerify = async (e: React.FormEvent) => {
    e.preventDefault();
    if (Date.now() < cooldownUntil) {
      setError('Too many attempts. Please wait a few seconds before trying again.');
      return;
    }
    if (!activationKey.trim()) {
      setError('Please enter your private activation key.');
      return;
    }

    setSubmitting(true);
    setError('');
    try {
      const res = await verifyActivationKey(code, activationKey);
      if (!res.valid || !res.keyHash || !res.card) {
        const nextAttempts = attempts + 1;
        setAttempts(nextAttempts);
        if (nextAttempts >= 5) {
          setCooldownUntil(Date.now() + 15000);
          setAttempts(0);
        }
        setError(res.error || 'Invalid activation key.');
        return;
      }

      setActivationDraft({
        cardCode: code,
        keyHash: res.keyHash,
        productTypeName: res.card.productTypeName,
        permanentUrl: res.card.permanentUrl,
      });
      navigate(`/activate/${code}/details`);
    } catch {
      setError('Unable to verify activation key right now. Please try again.');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <PublicLayout minimal>
      <div className="max-w-md mx-auto px-6 py-12 sm:py-20">
        <div className="bg-white border border-slate-200 rounded-2xl p-8">
          <div className="flex items-center gap-2 text-xs text-slate-500 mb-4">
            <span className="font-mono text-slate-900 font-medium">{code}</span>
            <span aria-hidden="true">·</span>
            <span>{productName}</span>
          </div>

          <ActivationSteps current={1} />

          <h1 className="text-2xl font-bold tracking-[-0.02em] text-[#0F172A] mb-2">
            Activate your WAVEit product
          </h1>
          <p className="text-sm text-slate-600 leading-relaxed mb-6">
            Step 1 of 3: Enter the activation key provided with your product to verify ownership.
          </p>

          {loading ? (
            <div className="py-8 text-center text-sm text-slate-500">Checking product...</div>
          ) : statusError ? (
            <div className="space-y-4">
              <p className="text-sm text-red-700 bg-red-50 border border-red-200 rounded-lg p-3.5">
                {statusError}
              </p>
              <div className="flex gap-3">
                <Link
                  to={`/manage/${code}`}
                  className="flex-1 text-center px-4 py-2.5 rounded-lg bg-[#0F172A] text-white text-sm font-medium hover:bg-slate-800"
                >
                  Manage Product
                </Link>
                <Link
                  to="/support"
                  className="flex-1 text-center px-4 py-2.5 rounded-lg border border-slate-300 text-slate-700 text-sm font-medium hover:bg-slate-50"
                >
                  Get Help
                </Link>
              </div>
            </div>
          ) : (
            <form onSubmit={handleVerify} className="space-y-5">
              <div>
                <label
                  htmlFor="activation-key-input"
                  className="block text-sm font-medium text-slate-700 mb-1.5"
                >
                  Private activation key
                </label>
                <div className="relative">
                  <KeyRound
                    className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2"
                    aria-hidden="true"
                  />
                  <input
                    id="activation-key-input"
                    type="text"
                    value={activationKey}
                    onChange={(e) => setActivationKey(e.target.value)}
                    placeholder="WAVE-7K9M-X4P2-8R6T"
                    autoComplete="off"
                    className="w-full pl-10 pr-3.5 py-3 rounded-lg border border-slate-300 font-mono text-sm uppercase tracking-wider text-slate-900 placeholder:text-slate-400 focus:border-[#2563EB] focus:ring-2 focus:ring-[#2563EB]/20 outline-none"
                  />
                </div>
              </div>

              {error && (
                <p role="alert" className="text-sm text-red-600">
                  {error}
                </p>
              )}

              <button
                type="submit"
                disabled={submitting}
                className="w-full inline-flex items-center justify-center gap-2 px-5 py-3 rounded-lg bg-[#2563EB] text-white text-sm font-medium hover:bg-[#1D4ED8] transition-colors cursor-pointer disabled:opacity-60"
              >
                {submitting ? 'Verifying...' : 'Activate'}
                <ArrowRight className="w-4 h-4" aria-hidden="true" />
              </button>
            </form>
          )}

          <div className="mt-6 pt-5 border-t border-slate-100 text-center">
            <Link to="/support" className="text-xs text-slate-500 hover:text-slate-800">
              Need help finding your activation key? Contact support
            </Link>
          </div>
        </div>
      </div>
    </PublicLayout>
  );
}
