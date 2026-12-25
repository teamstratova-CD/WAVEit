import React, { useState } from 'react';
import { Link } from 'react-router-dom';
import { Menu, X } from 'lucide-react';
import { BrandMark } from './BrandMark';

export function PublicLayout({
  children,
  minimal = false,
}: {
  children: React.ReactNode;
  minimal?: boolean;
}) {
  const [mobileOpen, setMobileOpen] = useState(false);

  return (
    <div className="min-h-screen flex flex-col bg-[#F8FAFC] text-[#0F172A]">
      <header className="sticky top-0 z-30 bg-white/95 backdrop-blur-sm border-b border-slate-200/80">
        <div className="max-w-[1200px] mx-auto px-6 h-16 flex items-center justify-between gap-8">
          {/* Zone 1: Single-line brand wordmark */}
          <Link to="/" className="whitespace-nowrap shrink-0" aria-label="WAVEit home">
            <BrandMark />
          </Link>

          {/* Zone 2: Clean single-line navigation links */}
          {!minimal && (
            <nav
              aria-label="Primary"
              className="hidden md:flex items-center gap-7 text-sm font-medium text-slate-600"
            >
              <a
                href="/#how-it-works"
                className="hover:text-slate-900 transition-colors whitespace-nowrap shrink-0"
              >
                How It Works
              </a>
              <a
                href="/#products"
                className="hover:text-slate-900 transition-colors whitespace-nowrap shrink-0"
              >
                Products
              </a>
              <Link
                to="/manage"
                className="hover:text-slate-900 transition-colors whitespace-nowrap shrink-0"
              >
                Manage
              </Link>
              <Link
                to="/support"
                className="hover:text-slate-900 transition-colors whitespace-nowrap shrink-0"
              >
                Support
              </Link>
              <Link
                to="/admin"
                className="hover:text-slate-900 transition-colors whitespace-nowrap shrink-0"
              >
                Admin
              </Link>
            </nav>
          )}

          {/* Zone 3: Single primary CTA */}
          <div className="flex items-center gap-3 shrink-0">
            <Link
              to="/activate"
              className="hidden sm:inline-flex items-center justify-center px-4 py-2 rounded-lg bg-[#2563EB] text-white text-sm font-medium hover:bg-[#1D4ED8] transition-colors whitespace-nowrap shrink-0"
            >
              Activate Product
            </Link>
            {!minimal && (
              <button
                type="button"
                aria-label={mobileOpen ? 'Close navigation menu' : 'Open navigation menu'}
                aria-expanded={mobileOpen}
                onClick={() => setMobileOpen((v) => !v)}
                className="md:hidden inline-flex items-center justify-center w-10 h-10 rounded-lg border border-slate-200 text-slate-700 hover:bg-slate-50 cursor-pointer"
              >
                {mobileOpen ? <X className="w-5 h-5" /> : <Menu className="w-5 h-5" />}
              </button>
            )}
          </div>
        </div>

        {!minimal && mobileOpen && (
          <nav
            aria-label="Mobile"
            className="md:hidden border-t border-slate-200 bg-white px-6 py-4 flex flex-col gap-3 text-sm font-medium text-slate-700"
          >
            <a href="/#how-it-works" onClick={() => setMobileOpen(false)} className="py-1">
              How It Works
            </a>
            <a href="/#products" onClick={() => setMobileOpen(false)} className="py-1">
              Products
            </a>
            <Link to="/manage" onClick={() => setMobileOpen(false)} className="py-1">
              Manage My Product
            </Link>
            <Link to="/support" onClick={() => setMobileOpen(false)} className="py-1">
              Support
            </Link>
            <Link to="/admin" onClick={() => setMobileOpen(false)} className="py-1">
              Admin Console
            </Link>
            <Link
              to="/activate"
              onClick={() => setMobileOpen(false)}
              className="mt-2 inline-flex items-center justify-center px-4 py-2.5 rounded-lg bg-[#2563EB] text-white text-sm font-medium"
            >
              Activate Product
            </Link>
          </nav>
        )}
      </header>

      <main className="flex-1">{children}</main>

      <footer className="border-t border-slate-200 bg-white">
        <div className="max-w-[1200px] mx-auto px-6 py-10 flex flex-col md:flex-row items-start md:items-center justify-between gap-6">
          <div className="space-y-2">
            <BrandMark />
            <p className="text-xs text-slate-500">
              One Tap. Endless Possibilities. Dynamic QR and NFC smart product platform.
            </p>
          </div>
          <nav
            aria-label="Footer"
            className="flex flex-wrap items-center gap-x-6 gap-y-2 text-sm text-slate-600"
          >
            <Link to="/manage" className="hover:text-slate-900 whitespace-nowrap">
              Manage Product
            </Link>
            <Link to="/support" className="hover:text-slate-900 whitespace-nowrap">
              Support
            </Link>
            <Link to="/report-abuse" className="hover:text-slate-900 whitespace-nowrap">
              Report Abuse
            </Link>
            <Link to="/privacy" className="hover:text-slate-900 whitespace-nowrap">
              Privacy Policy
            </Link>
            <Link to="/terms" className="hover:text-slate-900 whitespace-nowrap">
              Terms of Service
            </Link>
          </nav>
        </div>
      </footer>
    </div>
  );
}
