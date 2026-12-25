import React, { useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import { ArrowLeft, ArrowRight, Mail, Phone, User } from 'lucide-react';
import { PublicLayout } from '../components/PublicLayout';
import { ActivationSteps } from '../components/ActivationSteps';
import { useAuth } from '../components/AuthContext';
import { normalizeCardCode } from '../utils/codes';
import { validateCustomerRegistration } from '../utils/registrationValidator';

export function ActivateDetailsPage() {
  const { cardId } = useParams<{ cardId: string }>();
  const navigate = useNavigate();
  const { activationDraft, setActivationDraft } = useAuth();
  const code = normalizeCardCode(cardId || '');

  const [fullName, setFullName] = useState(activationDraft?.customerDetails?.fullName || '');
  const [email, setEmail] = useState(activationDraft?.customerDetails?.email || '');
  const [phone, setPhone] = useState(activationDraft?.customerDetails?.phone || '');
  const [error, setError] = useState('');

  if (!activationDraft || activationDraft.cardCode !== code) {
    return (
      <PublicLayout minimal>
        <div className="max-w-md mx-auto px-6 py-16">
          <div className="bg-white border border-slate-200 rounded-2xl p-8 text-center space-y-4">
            <h1 className="text-xl font-semibold text-[#0F172A]">Verify your key first</h1>
            <p className="text-sm text-slate-600">
              Please complete Step 1 by entering your private activation key before registering your
              details.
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

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    setError('');

    const check = validateCustomerRegistration({ fullName, email, phone });
    if (!check.valid || !check.normalized) {
      setError(check.error || 'Please review your details.');
      return;
    }

    setActivationDraft({
      ...activationDraft,
      customerDetails: check.normalized,
    });
    navigate(`/activate/${code}/setup`);
  };

  return (
    <PublicLayout minimal>
      <div className="max-w-md mx-auto px-6 py-10 sm:py-16">
        <div className="bg-white border border-slate-200 rounded-2xl p-7 sm:p-8">
          <div className="flex items-center gap-2 text-xs text-slate-500 mb-3">
            <span className="font-mono font-medium text-slate-900">{code}</span>
            <span aria-hidden="true">·</span>
            <span>{activationDraft.productTypeName}</span>
          </div>

          <ActivationSteps current={2} />

          <h1 className="text-2xl font-bold tracking-[-0.02em] text-[#0F172A] mb-1.5">
            Register your details
          </h1>
          <p className="text-sm text-slate-600 mb-6">
            Step 2 of 3: Enter your contact details to link this product to you.
          </p>

          <form onSubmit={handleSubmit} className="space-y-4">
            <div>
              <label
                htmlFor="reg-full-name"
                className="block text-sm font-medium text-slate-800 mb-1.5"
              >
                Full Name
              </label>
              <div className="relative">
                <User
                  className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2"
                  aria-hidden="true"
                />
                <input
                  id="reg-full-name"
                  type="text"
                  required
                  value={fullName}
                  onChange={(e) => setFullName(e.target.value)}
                  placeholder="Alex Sharma"
                  autoComplete="name"
                  className="w-full pl-10 pr-3.5 py-2.5 rounded-lg border border-slate-300 text-sm text-slate-900 placeholder:text-slate-400 focus:border-[#2563EB] focus:ring-2 focus:ring-[#2563EB]/20 outline-none"
                />
              </div>
            </div>

            <div>
              <label
                htmlFor="reg-email"
                className="block text-sm font-medium text-slate-800 mb-1.5"
              >
                Email
              </label>
              <div className="relative">
                <Mail
                  className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2"
                  aria-hidden="true"
                />
                <input
                  id="reg-email"
                  type="email"
                  required
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  placeholder="you@business.com"
                  autoComplete="email"
                  className="w-full pl-10 pr-3.5 py-2.5 rounded-lg border border-slate-300 text-sm text-slate-900 placeholder:text-slate-400 focus:border-[#2563EB] focus:ring-2 focus:ring-[#2563EB]/20 outline-none"
                />
              </div>
            </div>

            <div>
              <label
                htmlFor="reg-phone"
                className="block text-sm font-medium text-slate-800 mb-1.5"
              >
                Phone Number
              </label>
              <div className="relative">
                <Phone
                  className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2"
                  aria-hidden="true"
                />
                <input
                  id="reg-phone"
                  type="tel"
                  required
                  value={phone}
                  onChange={(e) => setPhone(e.target.value)}
                  placeholder="+91 98765 43210"
                  autoComplete="tel"
                  className="w-full pl-10 pr-3.5 py-2.5 rounded-lg border border-slate-300 text-sm text-slate-900 placeholder:text-slate-400 focus:border-[#2563EB] focus:ring-2 focus:ring-[#2563EB]/20 outline-none"
                />
              </div>
            </div>

            {error && (
              <p role="alert" className="text-sm text-red-600 bg-red-50 border border-red-200 rounded-lg p-3">
                {error}
              </p>
            )}

            <div className="pt-2 flex items-center gap-3">
              <Link
                to={`/activate/${code}`}
                className="inline-flex items-center justify-center gap-1.5 px-4 py-2.5 rounded-lg border border-slate-300 text-slate-700 text-sm font-medium hover:bg-slate-50"
              >
                <ArrowLeft className="w-4 h-4" aria-hidden="true" />
                Back
              </Link>
              <button
                type="submit"
                className="flex-1 inline-flex items-center justify-center gap-2 px-5 py-2.5 rounded-lg bg-[#2563EB] text-white text-sm font-medium hover:bg-[#1D4ED8] transition-colors cursor-pointer"
              >
                Continue
                <ArrowRight className="w-4 h-4" aria-hidden="true" />
              </button>
            </div>
          </form>
        </div>
      </div>
    </PublicLayout>
  );
}
