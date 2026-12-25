export type SupportEmailResult = {
  delivered: boolean;
  provider: 'server' | 'formspree' | 'emailjs' | 'none';
  error?: string;
};

export const DEFAULT_SUPPORT_EMAIL = 'teamstratova@gmail.com';

export interface SupportPayload {
  ticketId: string;
  name: string;
  email: string;
  cardCode?: string;
  subject: string;
  message: string;
}

export function validateSupportInquiry(input: {
  name: string;
  email: string;
  cardCode?: string;
  subject: string;
  message: string;
}): { valid: boolean; error?: string } {
  const name = input.name.trim();
  const email = input.email.trim();
  const subject = input.subject.trim();
  const message = input.message.trim();

  if (name.length < 2) {
    return { valid: false, error: 'Please enter your full name.' };
  }
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(email)) {
    return { valid: false, error: 'Please enter a valid email address.' };
  }
  if (subject.length < 3) {
    return { valid: false, error: 'Please enter a brief subject.' };
  }
  if (message.length < 10) {
    return { valid: false, error: 'Please provide at least 10 characters in your message.' };
  }
  return { valid: true };
}

export function buildSupportMailtoUrl(
  payload: {
    name: string;
    email: string;
    cardCode?: string;
    subject: string;
    message: string;
    ticketId?: string;
  },
  recipient: string = DEFAULT_SUPPORT_EMAIL
): string {
  const safeTo = (recipient || DEFAULT_SUPPORT_EMAIL).trim();
  const prefix = payload.cardCode ? `[WAVEit ${payload.cardCode}] ` : '[WAVEit Support] ';
  const subject = `${prefix}${payload.subject.trim()}`;
  const lines = [
    `Name: ${payload.name.trim()}`,
    `Reply-To Email: ${payload.email.trim()}`,
    payload.cardCode ? `Product ID: ${payload.cardCode.trim()}` : '',
    payload.ticketId ? `Ticket ID: ${payload.ticketId}` : '',
    '',
    payload.message.trim(),
  ].filter((line, idx, arr) => line !== '' || (idx > 0 && arr[idx - 1] !== ''));
  const body = lines.join('\n');
  return `mailto:${encodeURIComponent(safeTo)}?subject=${encodeURIComponent(subject)}&body=${encodeURIComponent(body)}`;
}

/**
 * Attempts real email delivery using configured providers in priority order:
 * 1. Serverless endpoint `/api/support` (direct Gmail SMTP via server-side GMAIL_USER / GMAIL_APP_PASSWORD)
 * 2. Optional client-side Formspree or EmailJS env vars if configured
 * Never throws or fabricates success when no mail credentials are configured.
 */
export async function sendSupportEmailNotification(
  payload: SupportPayload,
  recipientEmail: string = DEFAULT_SUPPORT_EMAIL
): Promise<SupportEmailResult> {
  const env = typeof import.meta !== 'undefined' ? (import.meta.env ?? {}) : {};

  // 1. Try serverless /api/support (works on Vercel deployments with GMAIL_USER & GMAIL_APP_PASSWORD)
  try {
    const res = await fetch('/api/support', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ ...payload, toEmail: recipientEmail }),
    });
    const contentType = res.headers.get('content-type') || '';
    if (contentType.includes('application/json')) {
      const data = (await res.json()) as { delivered?: boolean; error?: string };
      if (res.ok && data.delivered) {
        return { delivered: true, provider: 'server' };
      }
      if (!res.ok && data.error) {
        // Fall through to client providers if configured, otherwise preserve reason
        const fallback = await tryClientEmailProviders(payload, recipientEmail, env);
        if (fallback.delivered) return fallback;
        return { delivered: false, provider: 'server', error: data.error };
      }
    }
  } catch {
    // Ignore when /api/support is not served (e.g. pure static Vite preview)
  }

  return tryClientEmailProviders(payload, recipientEmail, env);
}

async function tryClientEmailProviders(
  payload: SupportPayload,
  recipientEmail: string,
  env: Record<string, string | undefined>
): Promise<SupportEmailResult> {
  const formspreeEndpoint = (env.VITE_FORMSPREE_ENDPOINT || '').trim();
  if (formspreeEndpoint) {
    try {
      const res = await fetch(formspreeEndpoint, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Accept: 'application/json',
        },
        body: JSON.stringify({
          name: payload.name,
          email: payload.email,
          _replyto: payload.email,
          _subject: `[WAVEit Support${payload.cardCode ? ` · ${payload.cardCode}` : ''}] ${payload.subject}`,
          cardCode: payload.cardCode || 'N/A',
          ticketId: payload.ticketId,
          message: payload.message,
          recipient: recipientEmail,
        }),
      });
      if (res.ok) {
        return { delivered: true, provider: 'formspree' };
      }
      return { delivered: false, provider: 'formspree', error: `Email endpoint responded with HTTP ${res.status}.` };
    } catch {
      return { delivered: false, provider: 'formspree', error: 'Could not reach the configured Formspree endpoint.' };
    }
  }

  const serviceId = (env.VITE_EMAILJS_SERVICE_ID || '').trim();
  const templateId = (env.VITE_EMAILJS_TEMPLATE_ID || '').trim();
  const publicKey = (env.VITE_EMAILJS_PUBLIC_KEY || '').trim();
  if (serviceId && templateId && publicKey) {
    try {
      const res = await fetch('https://api.emailjs.com/api/v1.0/email/send', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          service_id: serviceId,
          template_id: templateId,
          user_id: publicKey,
          template_params: {
            to_email: recipientEmail,
            from_name: payload.name,
            from_email: payload.email,
            reply_to: payload.email,
            card_code: payload.cardCode || 'N/A',
            ticket_id: payload.ticketId,
            subject: payload.subject,
            message: payload.message,
          },
        }),
      });
      if (res.ok) {
        return { delivered: true, provider: 'emailjs' };
      }
      return { delivered: false, provider: 'emailjs', error: `EmailJS responded with HTTP ${res.status}.` };
    } catch {
      return { delivered: false, provider: 'emailjs', error: 'Could not reach EmailJS right now.' };
    }
  }

  return {
    delivered: false,
    provider: 'none',
    error: 'No live email delivery provider is configured in environment variables yet.',
  };
}
