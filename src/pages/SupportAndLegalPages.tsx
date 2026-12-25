import React, { useEffect, useState } from 'react';
import { CheckCircle2, Mail, Phone, MessageCircle, AlertTriangle, ExternalLink } from 'lucide-react';
import { PublicLayout } from '../components/PublicLayout';
import {
  getPublicSettings,
  submitAbuseReport,
  submitSupportTicket,
} from '../services/waveitApi';
import type { PlatformSettings } from '../types/waveit';
import { generateActionId } from '../utils/codes';
import {
  buildSupportMailtoUrl,
  DEFAULT_SUPPORT_EMAIL,
  sendSupportEmailNotification,
  validateSupportInquiry,
} from '../utils/supportEmail';

type SubmitResult = {
  ticketId: string;
  emailDelivered: boolean;
  savedToDatabase: boolean;
  emailError?: string;
  mailtoUrl: string;
};

export function SupportPage() {
  const [settings, setSettings] = useState<PlatformSettings | null>(null);
  const [name, setName] = useState('');
  const [email, setEmail] = useState('');
  const [cardCode, setCardCode] = useState('');
  const [subject, setSubject] = useState('');
  const [message, setMessage] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [result, setResult] = useState<SubmitResult | null>(null);
  const [error, setError] = useState('');

  useEffect(() => {
    getPublicSettings().then(setSettings).catch(() => {});
  }, []);

  const supportEmail = settings?.supportEmail?.trim() || DEFAULT_SUPPORT_EMAIL;

  const currentMailto = buildSupportMailtoUrl(
    { name, email, cardCode, subject, message },
    supportEmail
  );

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    const check = validateSupportInquiry({ name, email, cardCode, subject, message });
    if (!check.valid) {
      setError(check.error || 'Please review your support request details.');
      return;
    }

    setSubmitting(true);
    const ticketId = generateActionId('sup');
    const mailtoUrl = buildSupportMailtoUrl(
      { ticketId, name, email, cardCode, subject, message },
      supportEmail
    );

    try {
      // Attempt external email delivery first so Firestore stores the real delivery outcome
      const emailOutcome = await sendSupportEmailNotification(
        {
          ticketId,
          name: name.trim(),
          email: email.trim(),
          cardCode: cardCode.trim() || undefined,
          subject: subject.trim(),
          message: message.trim(),
        },
        supportEmail
      );

      let savedToDatabase = false;
      try {
        await submitSupportTicket({
          id: ticketId,
          name,
          email,
          cardCode,
          subject,
          message,
          emailDelivered: emailOutcome.delivered,
          emailProvider: emailOutcome.provider,
        });
        savedToDatabase = true;
      } catch {
        savedToDatabase = false;
      }

      if (!savedToDatabase && !emailOutcome.delivered) {
        setError(
          'Unable to send or save your request right now. Please email our team directly using the button below.'
        );
        return;
      }

      setResult({
        ticketId,
        emailDelivered: emailOutcome.delivered,
        savedToDatabase,
        emailError: emailOutcome.delivered ? undefined : emailOutcome.error,
        mailtoUrl,
      });
    } catch {
      setError('Unable to submit your request right now. Please try again or email us directly.');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <PublicLayout>
      <div className="max-w-[820px] mx-auto px-6 py-14">
        <h1 className="text-3xl font-bold tracking-[-0.025em] text-[#0F172A] mb-2">Support</h1>
        <p className="text-base text-slate-600 mb-8">
          Reach out for activation assistance, lost keys, password recovery, or bulk orders.
        </p>

        <div className="flex flex-wrap gap-6 mb-8 pb-6 border-b border-slate-200 text-sm text-slate-700">
          <a
            href={`mailto:${supportEmail}`}
            className="inline-flex items-center gap-2 hover:text-[#2563EB] transition-colors"
          >
            <Mail className="w-4 h-4 text-[#2563EB]" aria-hidden="true" />
            {supportEmail}
          </a>
          {settings?.supportPhone && (
            <span className="inline-flex items-center gap-2">
              <Phone className="w-4 h-4 text-[#2563EB]" aria-hidden="true" />
              {settings.supportPhone}
            </span>
          )}
          {settings?.supportWhatsapp && (
            <span className="inline-flex items-center gap-2">
              <MessageCircle className="w-4 h-4 text-[#2563EB]" aria-hidden="true" />
              {settings.supportWhatsapp}
            </span>
          )}
        </div>

        {result ? (
          <div className="bg-white border border-slate-200 rounded-2xl p-8 text-center space-y-4">
            {result.emailDelivered ? (
              <>
                <CheckCircle2 className="w-10 h-10 text-emerald-600 mx-auto" aria-hidden="true" />
                <h2 className="text-xl font-semibold text-[#0F172A]">Support request sent</h2>
                <p className="text-sm text-slate-600 max-w-md mx-auto">
                  Your inquiry has been delivered to <strong>{supportEmail}</strong>
                  {result.savedToDatabase ? ' and saved for tracking' : ''}. Reference ID:{' '}
                  <span className="font-mono text-slate-900">{result.ticketId}</span>.
                </p>
              </>
            ) : (
              <>
                <AlertTriangle className="w-10 h-10 text-amber-500 mx-auto" aria-hidden="true" />
                <h2 className="text-xl font-semibold text-[#0F172A]">
                  Request saved — email handoff ready
                </h2>
                <p className="text-sm text-slate-600 max-w-md mx-auto">
                  Your inquiry (<span className="font-mono text-slate-900">{result.ticketId}</span>)
                  has been saved, though direct email delivery isn&apos;t active right now. Send it
                  straight to <strong>{supportEmail}</strong> with one click below.
                </p>
                <div className="pt-1 flex flex-col sm:flex-row items-center justify-center gap-3">
                  <a
                    href={result.mailtoUrl}
                    className="inline-flex items-center gap-2 px-5 py-2.5 rounded-lg bg-[#2563EB] text-white text-sm font-medium hover:bg-[#1D4ED8]"
                  >
                    <Mail className="w-4 h-4" aria-hidden="true" />
                    Send via Email App ({supportEmail})
                    <ExternalLink className="w-3.5 h-3.5" aria-hidden="true" />
                  </a>
                </div>
              </>
            )}
            <div className="pt-2">
              <button
                type="button"
                onClick={() => {
                  setResult(null);
                  setSubject('');
                  setMessage('');
                }}
                className="text-sm font-medium text-[#2563EB] hover:underline cursor-pointer"
              >
                Submit another request
              </button>
            </div>
          </div>
        ) : (
          <form
            onSubmit={handleSubmit}
            className="bg-white border border-slate-200 rounded-2xl p-7 space-y-4"
          >
            <div className="grid sm:grid-cols-2 gap-4">
              <div>
                <label htmlFor="sup-name" className="block text-sm font-medium text-slate-700 mb-1.5">
                  Full name
                </label>
                <input
                  id="sup-name"
                  required
                  value={name}
                  onChange={(e) => setName(e.target.value)}
                  className="w-full px-3.5 py-2.5 rounded-lg border border-slate-300 text-sm outline-none focus:border-[#2563EB] focus:ring-2 focus:ring-[#2563EB]/20"
                />
              </div>
              <div>
                <label htmlFor="sup-email" className="block text-sm font-medium text-slate-700 mb-1.5">
                  Email address
                </label>
                <input
                  id="sup-email"
                  type="email"
                  required
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  className="w-full px-3.5 py-2.5 rounded-lg border border-slate-300 text-sm outline-none focus:border-[#2563EB] focus:ring-2 focus:ring-[#2563EB]/20"
                />
              </div>
            </div>
            <div className="grid sm:grid-cols-2 gap-4">
              <div>
                <label htmlFor="sup-card" className="block text-sm font-medium text-slate-700 mb-1.5">
                  Product ID (optional)
                </label>
                <input
                  id="sup-card"
                  value={cardCode}
                  onChange={(e) => setCardCode(e.target.value)}
                  placeholder="WV8K4M2X"
                  className="w-full px-3.5 py-2.5 rounded-lg border border-slate-300 font-mono text-sm uppercase outline-none focus:border-[#2563EB] focus:ring-2 focus:ring-[#2563EB]/20"
                />
              </div>
              <div>
                <label htmlFor="sup-subject" className="block text-sm font-medium text-slate-700 mb-1.5">
                  Subject
                </label>
                <input
                  id="sup-subject"
                  required
                  value={subject}
                  onChange={(e) => setSubject(e.target.value)}
                  className="w-full px-3.5 py-2.5 rounded-lg border border-slate-300 text-sm outline-none focus:border-[#2563EB] focus:ring-2 focus:ring-[#2563EB]/20"
                />
              </div>
            </div>
            <div>
              <label htmlFor="sup-message" className="block text-sm font-medium text-slate-700 mb-1.5">
                Message
              </label>
              <textarea
                id="sup-message"
                required
                rows={4}
                minLength={10}
                value={message}
                onChange={(e) => setMessage(e.target.value)}
                className="w-full px-3.5 py-2.5 rounded-lg border border-slate-300 text-sm outline-none focus:border-[#2563EB] focus:ring-2 focus:ring-[#2563EB]/20"
              />
            </div>
            {error && (
              <div role="alert" className="bg-red-50 border border-red-200 rounded-lg p-3.5 space-y-2">
                <p className="text-sm text-red-700">{error}</p>
                <a
                  href={currentMailto}
                  className="inline-flex items-center gap-1.5 text-sm font-medium text-[#2563EB] hover:underline"
                >
                  <Mail className="w-4 h-4" aria-hidden="true" />
                  Email {supportEmail} directly
                </a>
              </div>
            )}
            <div className="flex flex-wrap items-center gap-3 pt-1">
              <button
                type="submit"
                disabled={submitting}
                className="px-6 py-2.5 rounded-lg bg-[#2563EB] text-white text-sm font-medium hover:bg-[#1D4ED8] cursor-pointer disabled:opacity-60"
              >
                {submitting ? 'Sending...' : 'Send support request'}
              </button>
              <a
                href={currentMailto}
                className="inline-flex items-center gap-1.5 px-4 py-2.5 rounded-lg border border-slate-300 text-slate-700 text-sm font-medium hover:bg-slate-50"
              >
                <Mail className="w-4 h-4" aria-hidden="true" />
                Email directly
              </a>
            </div>
          </form>
        )}
      </div>
    </PublicLayout>
  );
}

export function ReportAbusePage() {
  const [cardCode, setCardCode] = useState('');
  const [reason, setReason] = useState('Phishing or scam');
  const [details, setDetails] = useState('');
  const [reporterEmail, setReporterEmail] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [sent, setSent] = useState(false);
  const [error, setError] = useState('');

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setSubmitting(true);
    setError('');
    try {
      await submitAbuseReport({ cardCode, reason, details, reporterEmail });
      setSent(true);
    } catch {
      setError('Could not submit your report. Please verify the Product ID and try again.');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <PublicLayout>
      <div className="max-w-[680px] mx-auto px-6 py-14">
        <h1 className="text-3xl font-bold tracking-[-0.025em] text-[#0F172A] mb-2">
          Report Abuse
        </h1>
        <p className="text-base text-slate-600 mb-8">
          Report suspicious, phishing, malware, or fraudulent destinations linked to a WAVEit
          product. Administrators review every report and can suspend offending links immediately.
        </p>

        {sent ? (
          <div className="bg-white border border-slate-200 rounded-2xl p-8 text-center space-y-3">
            <CheckCircle2 className="w-10 h-10 text-emerald-600 mx-auto" aria-hidden="true" />
            <h2 className="text-xl font-semibold text-[#0F172A]">Report submitted</h2>
            <p className="text-sm text-slate-600">
              Thank you for helping keep WAVEit safe. Our moderation team will inspect this product.
            </p>
          </div>
        ) : (
          <form
            onSubmit={handleSubmit}
            className="bg-white border border-slate-200 rounded-2xl p-7 space-y-4"
          >
            <div>
              <label htmlFor="ab-card" className="block text-sm font-medium text-slate-700 mb-1.5">
                Product ID
              </label>
              <input
                id="ab-card"
                required
                value={cardCode}
                onChange={(e) => setCardCode(e.target.value)}
                placeholder="WV8K4M2X"
                className="w-full px-3.5 py-2.5 rounded-lg border border-slate-300 font-mono text-sm uppercase"
              />
            </div>
            <div>
              <label htmlFor="ab-reason" className="block text-sm font-medium text-slate-700 mb-1.5">
                Reason
              </label>
              <select
                id="ab-reason"
                value={reason}
                onChange={(e) => setReason(e.target.value)}
                className="w-full px-3.5 py-2.5 rounded-lg border border-slate-300 bg-white text-sm"
              >
                <option>Phishing or scam</option>
                <option>Malware or harmful download</option>
                <option>Impersonation</option>
                <option>Illegal or prohibited content</option>
                <option>Other</option>
              </select>
            </div>
            <div>
              <label htmlFor="ab-details" className="block text-sm font-medium text-slate-700 mb-1.5">
                Details
              </label>
              <textarea
                id="ab-details"
                required
                rows={4}
                minLength={5}
                value={details}
                onChange={(e) => setDetails(e.target.value)}
                className="w-full px-3.5 py-2.5 rounded-lg border border-slate-300 text-sm"
              />
            </div>
            <div>
              <label htmlFor="ab-email" className="block text-sm font-medium text-slate-700 mb-1.5">
                Your email (optional)
              </label>
              <input
                id="ab-email"
                type="email"
                value={reporterEmail}
                onChange={(e) => setReporterEmail(e.target.value)}
                className="w-full px-3.5 py-2.5 rounded-lg border border-slate-300 text-sm"
              />
            </div>
            {error && <p className="text-sm text-red-600">{error}</p>}
            <button
              type="submit"
              disabled={submitting}
              className="px-6 py-2.5 rounded-lg bg-[#0F172A] text-white text-sm font-medium hover:bg-slate-800 cursor-pointer disabled:opacity-60"
            >
              {submitting ? 'Submitting...' : 'Submit abuse report'}
            </button>
          </form>
        )}
      </div>
    </PublicLayout>
  );
}

export function PrivacyPage() {
  return (
    <PublicLayout>
      <div className="max-w-[740px] mx-auto px-6 py-14 space-y-6 text-slate-700 leading-relaxed">
        <h1 className="text-3xl font-bold tracking-[-0.025em] text-[#0F172A]">Privacy Policy</h1>
        <p className="text-sm">
          WAVEit is designed to minimize personal data collection across public scans, product
          activation, and owner management.
        </p>
        <section className="space-y-2">
          <h2 className="text-lg font-semibold text-[#0F172A]">Public scans</h2>
          <p className="text-sm">
            When someone scans a QR code or taps an NFC tag, WAVEit records lightweight analytics
            such as timestamp, coarse device/browser category, optional source parameter, and
            destination snapshot. Raw IP addresses and sensitive device fingerprints are not stored.
          </p>
        </section>
        <section className="space-y-2">
          <h2 className="text-lg font-semibold text-[#0F172A]">Activation and passwords</h2>
          <p className="text-sm">
            Activation keys are stored as cryptographic SHA-256 hashes and become invalid once
            consumed. Management passwords are derived using PBKDF2-SHA256 and never stored in
            plaintext.
          </p>
        </section>
        <section className="space-y-2">
          <h2 className="text-lg font-semibold text-[#0F172A]">Optional recovery email</h2>
          <p className="text-sm">
            Providing a recovery email during activation is optional. Recovery emails are only used
            to assist with product ownership verification and account recovery.
          </p>
        </section>
      </div>
    </PublicLayout>
  );
}

export function TermsPage() {
  return (
    <PublicLayout>
      <div className="max-w-[740px] mx-auto px-6 py-14 space-y-6 text-slate-700 leading-relaxed">
        <h1 className="text-3xl font-bold tracking-[-0.025em] text-[#0F172A]">Terms of Service</h1>
        <section className="space-y-2">
          <h2 className="text-lg font-semibold text-[#0F172A]">Permitted destinations</h2>
          <p className="text-sm">
            Product owners may assign valid HTTP or HTTPS destinations. Phishing, malware,
            impersonation, and redirect loops are strictly prohibited. Administrators may suspend
            products that violate these rules.
          </p>
        </section>
        <section className="space-y-2">
          <h2 className="text-lg font-semibold text-[#0F172A]">Permanent identifiers</h2>
          <p className="text-sm">
            Each physical WAVEit product uses a permanent public identifier. Retired identifiers are
            archived and not silently reassigned to other customers.
          </p>
        </section>
        <section className="space-y-2">
          <h2 className="text-lg font-semibold text-[#0F172A]">Activation keys</h2>
          <p className="text-sm">
            Keep your private activation key confidential until activation is complete. Lost unused
            keys can be revoked and replaced by an authorized administrator.
          </p>
        </section>
      </div>
    </PublicLayout>
  );
}
