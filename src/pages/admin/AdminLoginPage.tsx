import React, { useState } from 'react';
import { Link, Navigate, useNavigate } from 'react-router-dom';
import { Eye, EyeOff, ShieldCheck } from 'lucide-react';
import { BrandMark } from '../../components/BrandMark';
import { useAuth } from '../../components/AuthContext';

export function AdminLoginPage() {
  const {
    authReady,
    adminUser,
    isAuthorizedAdmin,
    adminAuthError,
    signInAdmin,
    clearAdminAuthError,
  } = useAuth();
  const navigate = useNavigate();
  const [username, setUsername] = useState('');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [busy, setBusy] = useState(false);

  if (authReady && adminUser && isAuthorizedAdmin) {
    return <Navigate to="/admin" replace />;
  }

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setBusy(true);
    const ok = await signInAdmin(username, password);
    setBusy(false);
    if (ok) {
      setPassword('');
      navigate('/admin');
    }
  };

  return (
    <main className="min-h-screen flex flex-col items-center justify-center bg-[#F8FAFC] px-6 py-16">
      <div className="max-w-md w-full bg-white border border-slate-200 rounded-2xl p-8">
        <div className="flex items-center justify-between mb-6">
          <BrandMark />
          <ShieldCheck className="w-5 h-5 text-[#2563EB]" aria-hidden="true" />
        </div>

        <h1 className="text-2xl font-bold tracking-[-0.02em] text-[#0F172A] mb-2">
          Administrator sign in
        </h1>
        <p className="text-sm text-slate-600 leading-relaxed mb-6">
          Enter your administrator username and password to manage batches, products, and platform
          settings.
        </p>

        <form onSubmit={handleSubmit} className="space-y-4">
          <div>
            <label htmlFor="admin-username" className="block text-sm font-medium text-[#0F172A] mb-1.5">
              Username
            </label>
            <input
              id="admin-username"
              name="username"
              type="text"
              autoComplete="username"
              required
              value={username}
              onChange={(e) => {
                setUsername(e.target.value);
                if (adminAuthError) clearAdminAuthError();
              }}
              placeholder="Enter admin username"
              className="w-full px-4 py-2.5 rounded-lg border border-slate-300 text-sm text-[#0F172A] focus:outline-none focus:ring-2 focus:ring-[#2563EB]/30 focus:border-[#2563EB]"
            />
          </div>

          <div>
            <label htmlFor="admin-password" className="block text-sm font-medium text-[#0F172A] mb-1.5">
              Password
            </label>
            <div className="relative">
              <input
                id="admin-password"
                name="password"
                type={showPassword ? 'text' : 'password'}
                autoComplete="current-password"
                required
                value={password}
                onChange={(e) => {
                  setPassword(e.target.value);
                  if (adminAuthError) clearAdminAuthError();
                }}
                placeholder="Enter password"
                className="w-full px-4 py-2.5 pr-11 rounded-lg border border-slate-300 text-sm text-[#0F172A] focus:outline-none focus:ring-2 focus:ring-[#2563EB]/30 focus:border-[#2563EB]"
              />
              <button
                type="button"
                onClick={() => setShowPassword((prev) => !prev)}
                aria-label={showPassword ? 'Hide password' : 'Show password'}
                className="absolute right-3 top-1/2 -translate-y-1/2 text-slate-500 hover:text-slate-800 cursor-pointer"
              >
                {showPassword ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
              </button>
            </div>
          </div>

          {adminAuthError && (
            <p
              role="alert"
              className="text-sm text-red-700 bg-red-50 border border-red-200 rounded-lg p-3"
            >
              {adminAuthError}
            </p>
          )}

          <button
            type="submit"
            disabled={busy}
            className="w-full inline-flex items-center justify-center px-5 py-3 rounded-lg bg-[#0F172A] text-white text-sm font-medium hover:bg-slate-800 transition-colors cursor-pointer disabled:opacity-60"
          >
            {busy ? 'Signing in...' : 'Sign in to Admin Console'}
          </button>
        </form>

        <p className="text-xs text-slate-500 mt-6 leading-relaxed">
          Public visitors and product owners do not need an administrator account. Product owners
          should use the{' '}
          <Link to="/manage" className="text-[#2563EB] hover:underline">
            customer management portal
          </Link>
          .
        </p>
      </div>
      <Link to="/" className="mt-6 text-xs text-slate-500 hover:text-slate-800">
        ← Back to WAVEit home
      </Link>
    </main>
  );
}
