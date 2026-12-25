import crypto from 'node:crypto';
import nodemailer from 'nodemailer';

interface ApiRequest {
  method?: string;
  body?: unknown;
  headers?: Record<string, string | string[] | undefined>;
}

interface ApiResponse {
  status: (code: number) => ApiResponse;
  json: (body: unknown) => void;
  setHeader: (name: string, value: string) => void;
}

const DEFAULT_RECIPIENT = 'teamstratova@gmail.com';
const EMAIL_REGEX = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/;

function escapeHtml(text: string): string {
  return text
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

export default async function handler(req: ApiRequest, res: ApiResponse) {
  res.setHeader('Content-Type', 'application/json');

  if (req.method !== 'POST') {
    res.status(405).json({ delivered: false, error: 'Method not allowed.' });
    return;
  }

  const rawBody =
    typeof req.body === 'string'
      ? (() => {
          try {
            return JSON.parse(req.body);
          } catch {
            return {};
          }
        })()
      : (req.body as Record<string, unknown>) || {};

  const name = String(rawBody.name || '').trim().slice(0, 120);
  const email = String(rawBody.email || '').trim().slice(0, 254);
  const cardCode = String(rawBody.cardCode || '').trim().toUpperCase().slice(0, 32);
  const subject = String(rawBody.subject || '').trim().slice(0, 160);
  const message = String(rawBody.message || '').trim().slice(0, 1500);
  const ticketId = String(rawBody.ticketId || crypto.randomUUID().slice(0, 12)).trim().slice(0, 64);

  if (name.length < 2 || !EMAIL_REGEX.test(email) || subject.length < 3 || message.length < 10) {
    res.status(400).json({ delivered: false, error: 'Invalid support inquiry details.' });
    return;
  }

  const gmailUser = (process.env.GMAIL_USER || DEFAULT_RECIPIENT).trim();
  const gmailAppPassword = (process.env.GMAIL_APP_PASSWORD || '').replace(/\s+/g, '').trim();
  const toEmail = (process.env.SUPPORT_TO_EMAIL || gmailUser || DEFAULT_RECIPIENT).trim();

  if (!gmailUser || !gmailAppPassword) {
    res.status(200).json({
      delivered: false,
      reason: 'not_configured',
    });
    return;
  }

  const emailSubject = `[WAVEit Support${cardCode ? ` · ${cardCode}` : ''}] ${subject}`;
  const html = `
    <div style="font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', sans-serif; color: #0F172A; line-height: 1.5; max-width: 600px;">
      <h2 style="margin: 0 0 12px; font-size: 18px;">New WAVEit Support Inquiry</h2>
      <p style="margin: 0 0 6px;"><strong>Ticket ID:</strong> ${escapeHtml(ticketId)}</p>
      <p style="margin: 0 0 6px;"><strong>From:</strong> ${escapeHtml(name)} (${escapeHtml(email)})</p>
      ${cardCode ? `<p style="margin: 0 0 6px;"><strong>Product ID:</strong> ${escapeHtml(cardCode)}</p>` : ''}
      <p style="margin: 0 0 14px;"><strong>Subject:</strong> ${escapeHtml(subject)}</p>
      <div style="padding: 14px; background: #F8FAFC; border: 1px solid #E2E8F0; border-radius: 8px; white-space: pre-wrap;">${escapeHtml(message)}</div>
    </div>
  `;
  const text = `Ticket ID: ${ticketId}\nFrom: ${name} (${email})\n${cardCode ? `Product ID: ${cardCode}\n` : ''}Subject: ${subject}\n\n${message}`;

  try {
    const transporter = nodemailer.createTransport({
      host: 'smtp.gmail.com',
      port: 465,
      secure: true,
      auth: {
        user: gmailUser,
        pass: gmailAppPassword,
      },
    });

    await transporter.sendMail({
      from: `WAVEit Support <${gmailUser}>`,
      to: toEmail,
      replyTo: email,
      subject: emailSubject,
      html,
      text,
    });

    res.status(200).json({ delivered: true, provider: 'gmail_smtp' });
  } catch {
    res.status(502).json({
      delivered: false,
      error: 'Unable to send email through Gmail SMTP. Please verify your Gmail App Password.',
    });
  }
}
