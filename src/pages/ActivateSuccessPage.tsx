import { Link, useParams } from 'react-router-dom';
import { CheckCircle2, Copy, ExternalLink } from 'lucide-react';
import { PublicLayout } from '../components/PublicLayout';
import { useAuth } from '../components/AuthContext';
import { useToast } from '../components/ToastContext';
import { normalizeCardCode } from '../utils/codes';
import { isSafeDisplayHref } from '../utils/urlValidator';

export function ActivateSuccessPage() {
  const { cardId } = useParams<{ cardId: string }>();
  const { activationResult } = useAuth();
  const { notify } = useToast();
  const code = normalizeCardCode(cardId || activationResult?.cardCode || '');
  const safeDest = activationResult?.destinationUrl
    ? isSafeDisplayHref(activationResult.destinationUrl)
    : null;
  const managementUrl = `${window.location.origin}/manage/${code}`;

  const copyManagementLink = async () => {
    try {
      await navigator.clipboard.writeText(managementUrl);
      notify('Management link copied to clipboard.', 'success');
    } catch {
      notify('Could not copy link automatically.', 'error');
    }
  };

  return (
    <PublicLayout minimal>
      <div className="max-w-md mx-auto px-6 py-14 sm:py-20">
        <div className="bg-white border border-slate-200 rounded-2xl p-8 text-center">
          <CheckCircle2 className="w-12 h-12 text-emerald-600 mx-auto mb-4" aria-hidden="true" />
          <h1 className="text-2xl font-bold tracking-[-0.02em] text-[#0F172A] mb-2">
            Your WAVEit product is ready!
          </h1>
          <p className="text-sm text-slate-600 leading-relaxed mb-6">
            Your QR code and NFC product will now open your saved destination whenever someone scans
            or taps it.
          </p>

          <div className="text-left bg-slate-50 border border-slate-200 rounded-xl p-4 space-y-3 mb-6 text-sm">
            <div>
              <div className="text-xs text-slate-500">Product ID</div>
              <div className="font-mono font-medium text-[#0F172A] mt-0.5">{code}</div>
            </div>
            {safeDest && (
              <div>
                <div className="text-xs text-slate-500">Destination URL</div>
                <div className="text-slate-800 break-all mt-0.5">{safeDest}</div>
              </div>
            )}
          </div>

          <div className="space-y-2.5">
            {safeDest && (
              <a
                href={safeDest}
                target="_blank"
                rel="noopener noreferrer"
                className="w-full inline-flex items-center justify-center gap-2 px-5 py-3 rounded-lg bg-[#2563EB] text-white text-sm font-medium hover:bg-[#1D4ED8] transition-colors"
              >
                Test Destination
                <ExternalLink className="w-4 h-4" aria-hidden="true" />
              </a>
            )}
            <Link
              to="/customer/dashboard"
              className="w-full inline-flex items-center justify-center px-5 py-3 rounded-lg bg-[#0F172A] text-white text-sm font-medium hover:bg-slate-800 transition-colors"
            >
              Manage My Product
            </Link>
            <button
              type="button"
              onClick={copyManagementLink}
              className="w-full inline-flex items-center justify-center gap-2 px-5 py-2.5 rounded-lg border border-slate-300 text-slate-700 text-sm font-medium hover:bg-slate-50 cursor-pointer"
            >
              <Copy className="w-4 h-4" aria-hidden="true" />
              Copy Management Link
            </button>
          </div>
        </div>
      </div>
    </PublicLayout>
  );
}
