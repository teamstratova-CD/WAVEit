export interface StorageLike {
  getItem(key: string): string | null;
  setItem(key: string, value: string): void;
  removeItem(key: string): void;
}

export const ADMIN_SESSION_STORAGE_KEY = 'waveit.admin.session.v1';
export const OWNER_SESSION_STORAGE_KEY = 'waveit.owner.session.v1';
export const DEFAULT_SESSION_TTL_MS = 24 * 60 * 60 * 1000; // 24 hours

const HEX_64_REGEX = /^[a-f0-9]{64}$/;
const CARD_CODE_REGEX = /^[A-Z0-9-]{4,32}$/;

export interface PersistedAdminSession {
  version: 1;
  adminToken: string;
  username: string;
  expiresAt: number;
}

export interface PersistedOwnerCardRef {
  cardCode: string;
  credentialHash: string;
}

export interface PersistedOwnerSession {
  version: 1;
  ownerEmail: string;
  emailKey: string;
  activeCardCode: string;
  cardRefs: PersistedOwnerCardRef[];
  expiresAt: number;
}

function getDefaultStorage(): StorageLike | null {
  try {
    if (typeof window !== 'undefined' && window.localStorage) {
      return window.localStorage;
    }
  } catch {
    // Ignore storage access restrictions (e.g., private browsing or disabled storage)
  }
  return null;
}

function isValidHex64(value: unknown): value is string {
  return typeof value === 'string' && HEX_64_REGEX.test(value);
}

function isValidCardCodeFormat(value: unknown): value is string {
  return typeof value === 'string' && CARD_CODE_REGEX.test(value);
}

export function saveAdminSession(
  params: { adminToken: string; username: string; ttlMs?: number },
  storage: StorageLike | null = getDefaultStorage(),
  now = Date.now()
): void {
  if (!storage || !isValidHex64(params.adminToken)) return;
  const payload: PersistedAdminSession = {
    version: 1,
    adminToken: params.adminToken,
    username: params.username.trim().slice(0, 64),
    expiresAt: now + (params.ttlMs ?? DEFAULT_SESSION_TTL_MS),
  };
  try {
    storage.setItem(ADMIN_SESSION_STORAGE_KEY, JSON.stringify(payload));
  } catch {
    // Ignore quota/storage errors
  }
}

export function loadAdminSession(
  storage: StorageLike | null = getDefaultStorage(),
  now = Date.now()
): PersistedAdminSession | null {
  if (!storage) return null;
  try {
    const raw = storage.getItem(ADMIN_SESSION_STORAGE_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as Partial<PersistedAdminSession>;
    if (
      parsed.version !== 1 ||
      !isValidHex64(parsed.adminToken) ||
      typeof parsed.username !== 'string' ||
      parsed.username.trim().length === 0 ||
      typeof parsed.expiresAt !== 'number' ||
      !Number.isFinite(parsed.expiresAt) ||
      parsed.expiresAt <= now
    ) {
      storage.removeItem(ADMIN_SESSION_STORAGE_KEY);
      return null;
    }
    return parsed as PersistedAdminSession;
  } catch {
    try {
      storage.removeItem(ADMIN_SESSION_STORAGE_KEY);
    } catch {
      // ignore
    }
    return null;
  }
}

export function clearAdminSession(storage: StorageLike | null = getDefaultStorage()): void {
  if (!storage) return;
  try {
    storage.removeItem(ADMIN_SESSION_STORAGE_KEY);
  } catch {
    // ignore
  }
}

export function saveOwnerSession(
  params: {
    ownerEmail: string;
    emailKey: string;
    activeCardCode: string;
    cardRefs: PersistedOwnerCardRef[];
    ttlMs?: number;
  },
  storage: StorageLike | null = getDefaultStorage(),
  now = Date.now()
): void {
  if (!storage || !isValidHex64(params.emailKey)) return;
  const cleanRefs = params.cardRefs
    .filter((r) => isValidCardCodeFormat(r.cardCode) && isValidHex64(r.credentialHash))
    .slice(0, 50);
  if (cleanRefs.length === 0) return;

  const activeCardCode = isValidCardCodeFormat(params.activeCardCode)
    ? params.activeCardCode
    : cleanRefs[0].cardCode;

  const payload: PersistedOwnerSession = {
    version: 1,
    ownerEmail: params.ownerEmail.trim().toLowerCase().slice(0, 254),
    emailKey: params.emailKey,
    activeCardCode,
    cardRefs: cleanRefs,
    expiresAt: now + (params.ttlMs ?? DEFAULT_SESSION_TTL_MS),
  };
  try {
    storage.setItem(OWNER_SESSION_STORAGE_KEY, JSON.stringify(payload));
  } catch {
    // ignore
  }
}

export function loadOwnerSession(
  storage: StorageLike | null = getDefaultStorage(),
  now = Date.now()
): PersistedOwnerSession | null {
  if (!storage) return null;
  try {
    const raw = storage.getItem(OWNER_SESSION_STORAGE_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as Partial<PersistedOwnerSession>;
    const validRefs = Array.isArray(parsed.cardRefs)
      ? parsed.cardRefs.filter(
          (r): r is PersistedOwnerCardRef =>
            Boolean(r) &&
            isValidCardCodeFormat((r as PersistedOwnerCardRef).cardCode) &&
            isValidHex64((r as PersistedOwnerCardRef).credentialHash)
        )
      : [];

    if (
      parsed.version !== 1 ||
      typeof parsed.ownerEmail !== 'string' ||
      !parsed.ownerEmail.includes('@') ||
      !isValidHex64(parsed.emailKey) ||
      validRefs.length === 0 ||
      typeof parsed.expiresAt !== 'number' ||
      !Number.isFinite(parsed.expiresAt) ||
      parsed.expiresAt <= now
    ) {
      storage.removeItem(OWNER_SESSION_STORAGE_KEY);
      return null;
    }

    return {
      version: 1,
      ownerEmail: parsed.ownerEmail.trim().toLowerCase(),
      emailKey: parsed.emailKey,
      activeCardCode:
        typeof parsed.activeCardCode === 'string' && isValidCardCodeFormat(parsed.activeCardCode)
          ? parsed.activeCardCode
          : validRefs[0].cardCode,
      cardRefs: validRefs.slice(0, 50),
      expiresAt: parsed.expiresAt,
    };
  } catch {
    try {
      storage.removeItem(OWNER_SESSION_STORAGE_KEY);
    } catch {
      // ignore
    }
    return null;
  }
}

export function clearOwnerSession(storage: StorageLike | null = getDefaultStorage()): void {
  if (!storage) return;
  try {
    storage.removeItem(OWNER_SESSION_STORAGE_KEY);
  } catch {
    // ignore
  }
}
