import { normalizeActivationKey, normalizeCardCode } from './codes';

function bytesToHex(bytes: Uint8Array): string {
  return Array.from(bytes)
    .map((b) => b.toString(16).padStart(2, '0'))
    .join('');
}

export async function sha256Hex(input: string): Promise<string> {
  const encoder = new TextEncoder();
  const data = encoder.encode(input);
  const digest = await globalThis.crypto.subtle.digest('SHA-256', data);
  return bytesToHex(new Uint8Array(digest));
}

/**
 * Computes the deterministic SHA-256 hash used as the Firestore document ID
 * for activation_locks/{keyHash}. Keyed with cardCode so keys are bound to one card.
 */
export async function hashActivationKey(cardCode: string, activationKey: string): Promise<string> {
  const normalizedCode = normalizeCardCode(cardCode);
  const normalizedKey = normalizeActivationKey(activationKey);
  return sha256Hex(`waveit-key-v1:${normalizedCode}:${normalizedKey}`);
}

/**
 * Derives a strong 256-bit PBKDF2-SHA256 credential verifier hash for a card owner's
 * management password. Used both as the secret vault lookup ID and verifier proof.
 */
export async function deriveOwnerCredentialHash(
  cardCode: string,
  password: string,
  iterations = 100000
): Promise<string> {
  const encoder = new TextEncoder();
  const normalizedCode = normalizeCardCode(cardCode);
  const keyMaterial = await globalThis.crypto.subtle.importKey(
    'raw',
    encoder.encode(password),
    'PBKDF2',
    false,
    ['deriveBits']
  );

  const derivedBits = await globalThis.crypto.subtle.deriveBits(
    {
      name: 'PBKDF2',
      salt: encoder.encode(`waveit-owner-v1:${normalizedCode}`),
      iterations,
      hash: 'SHA-256',
    },
    keyMaterial,
    256
  );

  return bytesToHex(new Uint8Array(derivedBits));
}

export function normalizeOwnerEmail(email: string): string {
  return email.trim().toLowerCase();
}

/**
 * Derives a deterministic 256-bit PBKDF2-SHA256 secret lookup key from a normalized
 * owner email + management password. Used as the Firestore document ID for
 * owner_email_keys/{emailKey} so emails can never be enumerated without the password.
 */
export async function deriveOwnerEmailKey(
  email: string,
  password: string,
  iterations = 100000
): Promise<string> {
  const encoder = new TextEncoder();
  const normalizedEmail = normalizeOwnerEmail(email);
  const keyMaterial = await globalThis.crypto.subtle.importKey(
    'raw',
    encoder.encode(password),
    'PBKDF2',
    false,
    ['deriveBits']
  );

  const derivedBits = await globalThis.crypto.subtle.deriveBits(
    {
      name: 'PBKDF2',
      salt: encoder.encode(`waveit-owner-email-v1:${normalizedEmail}`),
      iterations,
      hash: 'SHA-256',
    },
    keyMaterial,
    256
  );

  return bytesToHex(new Uint8Array(derivedBits));
}

export function validatePasswordStrength(password: string): { valid: boolean; error?: string } {
  if (password.length < 8) {
    return { valid: false, error: 'Management password must be at least 8 characters long.' };
  }
  if (password.length > 128) {
    return { valid: false, error: 'Management password must be 128 characters or fewer.' };
  }
  if (!/[A-Za-z]/.test(password) || !/[0-9]/.test(password)) {
    return { valid: false, error: 'Password must include both letters and numbers.' };
  }
  return { valid: true };
}
