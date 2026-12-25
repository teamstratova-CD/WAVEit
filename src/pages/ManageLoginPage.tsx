import React, { useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import { Eye, EyeOff, Lock } from 'lucide-react';
import { PublicLayout } from '../components/PublicLayout';
import { useAuth } from '../components/AuthContext';
import { loginCardOwner } from '../services/waveitApi';
import { normalizeCardCode } from '../utils/codes';

export function ManageLoginPage() {
  const { cardId } = useParams<{ cardId?: string }>();
  const navigate = useNavigate();
  const { setOwnerSession } = useAuth();

  const [code, setCode] = useState(cardId ? normalizeCardCode(cardId) : '');
  const [password, setPassword] = useState('');
  const [showPwd, setShowPwd] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState('');

  const handleLogin = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    setSubmitting(true);
    try {
      const res = await loginCardOwner(code, password);
      if (!res.success || !res.credentialHash || !res.vault || !res.redirect) {
        setError(res.error || 'Invalid Product ID or password.');
        return;
      }
      setOwnerSession({
        cardCode: normalizeCardCode(code),
        credentialHash: res.credentialHash,
        vault: res.vault,
        redirect: res.redirect,
      });
      navigate('/customer/dashboard');
    } catch {
      setError('Unable to sign in right now. Please try again.');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <PublicLayout minimal>
      <div className="max-w-md mx-auto px-6 py-14 sm:py-20">
        <div className="bg-white border border-slate-200 rounded-2xl p-8">
          <div className="flex items-center gap-2 text-xs font-medium text-slate-500 mb-3">
            <Lock className="w-3.5 h-3.5" aria-hidden="true" />
            <span>Owner Management Portal</span>
          </div>
          <h1 className="text-2xl font-bold tracking-[-0.02em] text-[#0F172A] mb-2">
            Manage your product
          </h1>
          <p className="text-sm text-slate-600 mb-6">
            Enter your Product ID and management password to update your destination URL and view
            activity.
          </p>

          <form onSubmit={handleLogin} className="space-y-4">
            <div>
              <label
                htmlFor="manage-card-id"
                className="block text-sm font-medium text-slate-700 mb-1.5"
              >
                Product ID
              </label>
              <input
                id="manage-card-id"
                type="text"
                required
                value={code}
                onChange={(e) => setCode(e.target.value)}
                placeholder="WV8K4M2X"
                className="w-full px-3.5 py-2.5 rounded-lg border border-slate-300 font-mono text-sm uppercase tracking-wider text-slate-900 outline-none focus:border-[#2563EB] focus:ring-2 focus:ring-[#2563EB]/20"
              />
            </div>

            <div>
              <label
                htmlFor="manage-password"
                className="block text-sm font-medium text-slate-700 mb-1.5"
              >
                Management password
              </label>
              <div className="relative">
                <input
                  id="manage-password"
                  type={showPwd ? 'text' : 'password'}
                  required
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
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

            {error && (
              <p role="alert" className="text-sm text-red-600 bg-red-50 border border-red-200 rounded-lg p-3">
                {error}
              </p>
            )}

            <button
              type="submit"
              disabled={submitting}
              className="w-full py-3 rounded-lg bg-[#2563EB] text-white text-sm font-medium hover:bg-[#1D4ED8] transition-colors cursor-pointer disabled:opacity-60"
            >
              {submitting ? 'Signing in...' : 'Open Management Dashboard'}
            </button>
          </form>

          <div className="mt-6 pt-5 border-t border-slate-100 flex flex-col gap-2 text-center text-xs text-slate-500">
            <Link to="/support" className="hover:text-slate-800">
              Forgot password? Contact support for verified recovery
            </Link>
            <Link to="/activate" className="text-[#2563EB] hover:underline font-medium">
              Need to activate a new product?
            </Link>
          </div>
        </div>
      </div>
    </PublicLayout>
  );
}
