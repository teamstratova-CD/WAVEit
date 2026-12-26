import { useEffect, useRef, useState } from 'react';
import { Link, useNavigate, useParams, useSearchParams } from 'react-router-dom';
import { AlertCircle, Archive, ExternalLink, PauseCircle, RotateCw, SearchX } from 'lucide-react';
import { BrandMark } from '../components/BrandMark';
import { DigitalProfileCardView } from '../components/DigitalProfileCardView';
import {
  getPublicProfile,
  getPublicRedirect,
  recordPublicScanNonBlocking,
} from '../services/waveitApi';
import type { PublicProfile } from '../types/waveit';
import { normalizeCardCode } from '../utils/codes';
import { validateDestinationUrl } from '../utils/urlValidator';

type ResolveState =
  | { kind: 'loading' }
  | { kind: 'not_found' }
  | { kind: 'suspended' }
  | { kind: 'retired' }
  | { kind: 'missing_destination' }
  | { kind: 'error' }
  | { kind: 'redirecting'; destination: string }
  | { kind: 'card_profile'; profile: PublicProfile; scanCount: number };

export function RedirectPage() {
  const { cardId } = useParams<{ cardId: string }>();
  const [searchParams] = useSearchParams();
  const navigate = useNavigate();
  const [state, setState] = useState<ResolveState>({ kind: 'loading' });
  const resolvedForRef = useRef<string | null>(null);

  const resolve = async (force = false) => {
    const normalizedCode = cardId ? normalizeCardCode(cardId) : '';
    if (!normalizedCode) {
      setState({ kind: 'not_found' });
      return;
    }
    if (!force && resolvedForRef.current === normalizedCode) {
      return;
    }
    resolvedForRef.current = normalizedCode;
    setState({ kind: 'loading' });

    try {
      const card = await getPublicRedirect(normalizedCode);
      if (!card) {
        setState({ kind: 'not_found' });
        return;
      }

      if (card.cardStatus === 'unactivated') {
        navigate(`/activate/${card.cardCode}`, { replace: true });
        return;
      }

      if (card.cardStatus === 'suspended') {
        setState({ kind: 'suspended' });
        return;
      }

      if (card.cardStatus === 'retired') {
        setState({ kind: 'retired' });
        return;
      }

      if (card.activeProfileMode === 'card') {
        const profile = await getPublicProfile(card.cardCode);
        if (profile && profile.mode === 'card') {
          const sourceParam = searchParams.get('source');
          recordPublicScanNonBlocking(card, sourceParam).catch(() => {});
          setState({
            kind: 'card_profile',
            profile,
            scanCount: (card.scanCount || 0) + 1,
          });
          return;
        }
      }

      const check = validateDestinationUrl(card.destinationUrl, {
        cardCode: card.cardCode,
        ownHosts: [window.location.host, window.location.hostname],
      });

      if (!check.valid) {
        setState({ kind: 'missing_destination' });
        return;
      }

      setState({ kind: 'redirecting', destination: check.normalizedUrl });

      // Race atomic scan counting against a short timeout so counts persist reliably
      // without noticeably delaying the redirect.
      const sourceParam = searchParams.get('source');
      await Promise.race([
        recordPublicScanNonBlocking({ ...card, destinationUrl: check.normalizedUrl }, sourceParam),
        new Promise<void>((r) => setTimeout(r, 1000)),
      ]);

      window.location.replace(check.normalizedUrl);
    } catch {
      setState({ kind: 'error' });
    }
  };

  useEffect(() => {
    resolve();
  }, [cardId]);

  if (state.kind === 'card_profile') {
    return (
      <DigitalProfileCardView
        profile={state.profile}
        scanCount={state.scanCount}
      />
    );
  }

  if (state.kind === 'loading' || state.kind === 'redirecting') {
    return (
      <main className="min-h-screen flex flex-col items-center justify-center bg-white px-6 text-center">
        <div className="w-7 h-7 rounded-full border-2 border-slate-200 border-t-[#2563EB] animate-spin mb-5" />
        <p className="text-sm text-slate-600">
          {state.kind === 'redirecting' ? 'Opening destination...' : 'Loading product...'}
        </p>
        {state.kind === 'redirecting' && (
          <a
            href={state.destination}
            rel="noopener noreferrer"
            className="mt-5 inline-flex items-center gap-1.5 px-4 py-2 rounded-lg border border-slate-300 text-xs font-medium text-slate-700 hover:bg-slate-50"
          >
            Open destination now
            <ExternalLink className="w-3.5 h-3.5" aria-hidden="true" />
          </a>
        )}
      </main>
    );
  }

  const config =
    state.kind === 'not_found'
      ? {
          icon: SearchX,
          title: 'This WAVEit product could not be found.',
          body: 'Please verify the Product ID or scan the QR code printed on your product again.',
          color: 'text-slate-500',
        }
      : state.kind === 'suspended'
      ? {
          icon: PauseCircle,
          title: 'This WAVEit product is temporarily unavailable.',
          body: 'This link has been paused. If you own this product, please contact support for assistance.',
          color: 'text-amber-600',
        }
      : state.kind === 'retired'
      ? {
          icon: Archive,
          title: 'This WAVEit product has been retired.',
          body: 'This product identifier is archived and no longer active. Contact support if you need a replacement.',
          color: 'text-slate-500',
        }
      : state.kind === 'missing_destination'
      ? {
          icon: AlertCircle,
          title: 'No valid destination URL is configured yet.',
          body: 'This product is active, but its destination link is missing or invalid. Please update it in the management portal.',
          color: 'text-amber-600',
        }
      : {
          icon: AlertCircle,
          title: 'Unable to load product right now.',
          body: 'A temporary connection issue prevented us from checking this link. Please try again.',
          color: 'text-red-600',
        };

  const Icon = config.icon;

  return (
    <main className="min-h-screen flex flex-col items-center justify-center bg-[#F8FAFC] px-6 py-16">
      <div className="max-w-md w-full bg-white border border-slate-200 rounded-2xl p-8 text-center">
        <div className="flex justify-center mb-6">
          <BrandMark />
        </div>
        <Icon className={`w-10 h-10 mx-auto mb-4 ${config.color}`} aria-hidden="true" />
        <h1 className="text-xl font-semibold text-[#0F172A] mb-2">{config.title}</h1>
        <p className="text-sm text-slate-600 leading-relaxed mb-7">{config.body}</p>
        <div className="flex flex-col sm:flex-row items-center justify-center gap-3">
          {state.kind === 'error' && (
            <button
              type="button"
              onClick={() => resolve(true)}
              className="w-full sm:w-auto inline-flex items-center justify-center gap-2 px-5 py-2.5 rounded-lg bg-[#2563EB] text-white text-sm font-medium hover:bg-[#1D4ED8] cursor-pointer"
            >
              <RotateCw className="w-4 h-4" aria-hidden="true" />
              Retry
            </button>
          )}
          <Link
            to="/support"
            className="w-full sm:w-auto inline-flex items-center justify-center px-5 py-2.5 rounded-lg border border-slate-300 text-slate-700 text-sm font-medium hover:bg-slate-50"
          >
            Contact Support
          </Link>
        </div>
      </div>
    </main>
  );
}
