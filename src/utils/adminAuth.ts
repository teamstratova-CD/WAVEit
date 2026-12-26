import { sha256Hex } from './crypto';

export interface AdminSessionUser {
  uid: string;
  username: string;
  displayName: string;
  role: 'super_admin';
}

const ADMIN_USERNAME_NORMALIZED = 'shashank';
const ADMIN_DISPLAY_USERNAME = 'Shashank';
const ADMIN_PBKDF2_ITERATIONS = 100000;

/**
 * One-way SHA-256 verifier of `waveit-verify-v1:<PBKDF2-SHA256 adminToken>`.
 * Neither the plaintext password nor the derived admin workspace token is stored
 * in client source code or security rules.
 */
const ADMIN_CREDENTIAL_VERIFIER =
  '10fcf4ec0300c1930fc5cb7b4230c6506a5620d954aeb82cbad97c89a1d16819';

function bytesToHex(bytes: Uint8Array): string {
  return Array.from(bytes)
    .map((b) => b.toString(16).padStart(2, '0'))
    .join('');
}

export function normalizeAdminUsername(username: string): string {
  return username.trim().toLowerCase();
}

export function timingSafeEqualHex(a: string, b: string): boolean {
  if (a.length !== b.length) return false;
  let diff = 0;
  for (let i = 0; i < a.length; i++) {
    diff |= a.charCodeAt(i) ^ b.charCodeAt(i);
  }
  return diff === 0;
}

/**
 * Derives a 256-bit PBKDF2-SHA256 admin capability token from username + password.
 */
export async function deriveAdminToken(
  username: string,
  password: string,
  iterations = ADMIN_PBKDF2_ITERATIONS
): Promise<string> {
  const encoder = new TextEncoder();
  const normalizedUsername = normalizeAdminUsername(username);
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
      salt: encoder.encode(`waveit-admin-v1:${normalizedUsername}`),
      iterations,
      hash: 'SHA-256',
    },
    keyMaterial,
    256
  );

  return bytesToHex(new Uint8Array(derivedBits));
}

export async function deriveAdminVerifier(adminToken: string): Promise<string> {
  return sha256Hex(`waveit-verify-v1:${adminToken}`);
}

/**
 * Verifies administrator username and password via PBKDF2-SHA256 derivation and
 * constant-time comparison against the one-way verifier digest.
 */
export async function verifyAdminCredentials(
  username: string,
  password: string
): Promise<{
  valid: boolean;
  adminToken?: string;
  adminUser?: AdminSessionUser;
  error?: string;
}> {
  const normalizedUsername = normalizeAdminUsername(username);
  if (!normalizedUsername || !password) {
    return { valid: false, error: 'Please enter both your username and password.' };
  }

  // Always derive to avoid leaking username existence via timing differences
  const candidateToken = await deriveAdminToken(normalizedUsername, password);
  const candidateVerifier = await deriveAdminVerifier(candidateToken);

  const usernameMatches = normalizedUsername === ADMIN_USERNAME_NORMALIZED;
  const verifierMatches = timingSafeEqualHex(candidateVerifier, ADMIN_CREDENTIAL_VERIFIER);

  if (!usernameMatches || !verifierMatches) {
    return { valid: false, error: 'Invalid username or password.' };
  }

  return {
    valid: true,
    adminToken: candidateToken,
    adminUser: {
      uid: `admin_${ADMIN_USERNAME_NORMALIZED}`,
      username: ADMIN_DISPLAY_USERNAME,
      displayName: ADMIN_DISPLAY_USERNAME,
      role: 'super_admin',
    },
  };
}

/**
 * Re-verifies a persisted session token against the one-way SHA-256 verifier.
 */
export async function verifyPersistedAdminToken(token: string): Promise<{
  valid: boolean;
  adminUser?: AdminSessionUser;
}> {
  if (!/^[a-f0-9]{64}$/.test(token)) {
    return { valid: false };
  }
  const candidateVerifier = await deriveAdminVerifier(token);
  if (!timingSafeEqualHex(candidateVerifier, ADMIN_CREDENTIAL_VERIFIER)) {
    return { valid: false };
  }
  return {
    valid: true,
    adminUser: {
      uid: `admin_${ADMIN_USERNAME_NORMALIZED}`,
      username: ADMIN_DISPLAY_USERNAME,
      displayName: ADMIN_DISPLAY_USERNAME,
      role: 'super_admin',
    },
  };
}

let activeAdminToken: string | null = null;

export function setActiveAdminToken(token: string | null): void {
  activeAdminToken = token;
}

export function getActiveAdminToken(): string | null {
  return activeAdminToken;
}

