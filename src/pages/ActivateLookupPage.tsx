import React, { useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { ArrowRight } from 'lucide-react';
import { PublicLayout } from '../components/PublicLayout';
import { normalizeCardCode } from '../utils/codes';

export function ActivateLookupPage() {
  const navigate = useNavigate();
  const [cardId, setCardId] = useState('');
  const [error, setError] = useState('');

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const normalized = normalizeCardCode(cardId);
    if (!normalized || normalized.length < 4) {
      setError('Enter the Product ID printed with your WAVEit product (e.g., WV8K4M2X).');
      return;
    }
    setError('');
    navigate(`/activate/${normalized}`);
  };

  return (
    <PublicLayout minimal>
      <div className="max-w-md mx-auto px-6 py-16 sm:py-24">
        <div className="bg-white border border-slate-200 rounded-2xl p-8">
          <h1 className="text-2xl font-bold tracking-[-0.02em] text-[#0F172A] mb-2">
            Activate your WAVEit product
          </h1>
          <p className="text-sm text-slate-600 leading-relaxed mb-6">
            Enter your Product ID from your card, stand, or packaging insert to begin activation.
          </p>

          <form onSubmit={handleSubmit} className="space-y-4">
            <div>
              <label
                htmlFor="lookup-card-id"
                className="block text-sm font-medium text-slate-700 mb-1.5"
              >
                Product ID
              </label>
              <input
                id="lookup-card-id"
                type="text"
                value={cardId}
                onChange={(e) => setCardId(e.target.value)}
                placeholder="e.g. WV8K4M2X"
                autoComplete="off"
                className="w-full px-3.5 py-2.5 rounded-lg border border-slate-300 font-mono text-sm uppercase tracking-wider text-slate-900 placeholder:text-slate-400 placeholder:normal-case placeholder:tracking-normal focus:border-[#2563EB] focus:ring-2 focus:ring-[#2563EB]/20 outline-none"
              />
            </div>

            {error && (
              <p role="alert" className="text-sm text-red-600">
                {error}
              </p>
            )}

            <button
              type="submit"
              className="w-full inline-flex items-center justify-center gap-2 px-5 py-3 rounded-lg bg-[#2563EB] text-white text-sm font-medium hover:bg-[#1D4ED8] transition-colors cursor-pointer"
            >
              Continue
              <ArrowRight className="w-4 h-4" aria-hidden="true" />
            </button>
          </form>

          <p className="text-xs text-slate-500 mt-6 text-center">
            Already activated?{' '}
            <Link to="/manage" className="text-[#2563EB] hover:underline font-medium">
              Manage your product
            </Link>
          </p>
        </div>
      </div>
    </PublicLayout>
  );
}
