import React, { createContext, useCallback, useContext, useEffect, useState } from 'react';
import { testFirestoreConnection } from '../lib/firebase';
import type { OwnerVault, PublicRedirect } from '../types/waveit';
import {
  setActiveAdminToken,
  verifyAdminCredentials,
  verifyPersistedAdminToken,
  type AdminSessionUser,
} from '../utils/adminAuth';
import {
  clearAdminSession,
  clearOwnerSession,
  loadAdminSession,
  loadOwnerSession,
  saveAdminSession,
  saveOwnerSession,
} from '../utils/sessionStorage';
import {
  getPublicRedirect,
  restoreOwnerSessionFromRefs,
  subscribePublicRedirect,
} from '../services/waveitApi';

export interface OwnerSession {
  cardCode: string;
  credentialHash: string;
  vault: OwnerVault;
  redirect: PublicRedirect;
}

export interface ActivationDraft {
  cardCode: string;
  keyHash: string;
  productTypeName: string;
  permanentUrl: string;
  customerDetails?: {
    fullName: string;
    email: string;
    phone: string;
  };
}

interface AuthContextValue {
  adminUser: AdminSessionUser | null;
  authReady: boolean;
  ownerAuthReady: boolean;
  isAuthorizedAdmin: boolean;
  adminAuthError: string | null;
  signInAdmin: (username: string, password: string) => Promise<boolean>;
  signOutAdminUser: () => Promise<void>;
  clearAdminAuthError: () => void;
  ownerSession: OwnerSession | null;
  setOwnerSession: (session: OwnerSession | null) => void;
  ownerCards: OwnerSession[];
  ownerEmail: string | null;
  ownerEmailKey: string | null;
  setOwnerAuthSession: (params: {
    ownerEmail: string;
    emailKey: string;
    cards: OwnerSession[];
    activeCardCode?: string;
  }) => void;
  switchOwnerCard: (cardCode: string) => void;
  updateActiveOwnerCard: (session: OwnerSession, nextEmailKey?: string) => void;
  signOutOwner: () => void;
  activationDraft: ActivationDraft | null;
  setActivationDraft: (draft: ActivationDraft | null) => void;
  activationResult: { cardCode: string; destinationUrl: string; permanentUrl: string } | null;
  setActivationResult: (
    result: { cardCode: string; destinationUrl: string; permanentUrl: string } | null
  ) => void;
}

const AuthContext = createContext<AuthContextValue | null>(null);

export function AuthProvider({ children }: { children: React.ReactNode }) {
  const [adminUser, setAdminUser] = useState<AdminSessionUser | null>(null);
  const [authReady, setAuthReady] = useState(false);
  const [ownerAuthReady, setOwnerAuthReady] = useState(false);
  const [isAuthorizedAdmin, setIsAuthorizedAdmin] = useState(false);
  const [adminAuthError, setAdminAuthError] = useState<string | null>(null);

  const [ownerSession, setOwnerSessionState] = useState<OwnerSession | null>(null);
  const [ownerCards, setOwnerCards] = useState<OwnerSession[]>([]);
  const [ownerEmail, setOwnerEmail] = useState<string | null>(null);
  const [ownerEmailKey, setOwnerEmailKey] = useState<string | null>(null);

  const [activationDraft, setActivationDraft] = useState<ActivationDraft | null>(null);
  const [activationResult, setActivationResult] = useState<{
    cardCode: string;
    destinationUrl: string;
    permanentUrl: string;
  } | null>(null);

  // Hydrate and verify persisted Admin & Owner sessions before route guards redirect
  useEffect(() => {
    let cancelled = false;
    testFirestoreConnection();

    const hydrateAdmin = async () => {
      const saved = loadAdminSession();
      if (!saved) {
        if (!cancelled) setAuthReady(true);
        return;
      }
      const check = await verifyPersistedAdminToken(saved.adminToken);
      if (cancelled) return;
      if (check.valid && check.adminUser) {
        setActiveAdminToken(saved.adminToken);
        setAdminUser(check.adminUser);
        setIsAuthorizedAdmin(true);
      } else {
        clearAdminSession();
        setActiveAdminToken(null);
      }
      setAuthReady(true);
    };

    const hydrateOwner = async () => {
      const saved = loadOwnerSession();
      if (!saved) {
        if (!cancelled) setOwnerAuthReady(true);
        return;
      }
      try {
        const restoredCards = await restoreOwnerSessionFromRefs({
          ownerEmail: saved.ownerEmail,
          emailKey: saved.emailKey,
          cardRefs: saved.cardRefs,
        });
        if (cancelled) return;
        if (restoredCards.length === 0) {
          clearOwnerSession();
          setOwnerAuthReady(true);
          return;
        }
        const selected =
          restoredCards.find((c) => c.cardCode === saved.activeCardCode) || restoredCards[0];
        setOwnerEmail(saved.ownerEmail);
        setOwnerEmailKey(saved.emailKey);
        setOwnerCards(restoredCards);
        setOwnerSessionState(selected);
        // Refresh TTL & card refs list
        saveOwnerSession({
          ownerEmail: saved.ownerEmail,
          emailKey: saved.emailKey,
          activeCardCode: selected.cardCode,
          cardRefs: restoredCards.map((c) => ({
            cardCode: c.cardCode,
            credentialHash: c.credentialHash,
          })),
        });
      } catch {
        // Keep user signed out if restoration fails unexpectedly
        clearOwnerSession();
      } finally {
        if (!cancelled) setOwnerAuthReady(true);
      }
    };

    hydrateAdmin();
    hydrateOwner();

    return () => {
      cancelled = true;
    };
  }, []);

  // Live Firestore subscription for the active owner card (instant scanCount & redirect updates)
  const activeOwnerCardCode = ownerSession?.cardCode ?? null;
  useEffect(() => {
    if (!activeOwnerCardCode) return;

    const applyFreshRedirect = (fresh: PublicRedirect | null) => {
      if (!fresh) return;
      setOwnerSessionState((prev) => {
        if (!prev || prev.cardCode !== fresh.cardCode) return prev;
        if (
          prev.redirect.scanCount === fresh.scanCount &&
          prev.redirect.lastScannedAt === fresh.lastScannedAt &&
          prev.redirect.destinationUrl === fresh.destinationUrl &&
          prev.redirect.cardStatus === fresh.cardStatus &&
          prev.redirect.activeProfileId === fresh.activeProfileId &&
          prev.redirect.activeProfileMode === fresh.activeProfileMode &&
          prev.redirect.updatedAt === fresh.updatedAt
        ) {
          return prev;
        }
        return { ...prev, redirect: fresh };
      });
      setOwnerCards((prev) =>
        prev.map((c) => (c.cardCode === fresh.cardCode ? { ...c, redirect: fresh } : c))
      );
    };

    const unsubscribe = subscribePublicRedirect(activeOwnerCardCode, applyFreshRedirect);

    // Fallback refresh when tab regains focus after sleeping
    const refreshOnVisible = () => {
      if (document.visibilityState === 'visible') {
        getPublicRedirect(activeOwnerCardCode)
          .then(applyFreshRedirect)
          .catch(() => {});
      }
    };
    window.addEventListener('focus', refreshOnVisible);
    document.addEventListener('visibilitychange', refreshOnVisible);

    return () => {
      unsubscribe();
      window.removeEventListener('focus', refreshOnVisible);
      document.removeEventListener('visibilitychange', refreshOnVisible);
    };
  }, [activeOwnerCardCode]);

  const signInAdmin = useCallback(async (username: string, password: string) => {
    setAdminAuthError(null);
    try {
      const result = await verifyAdminCredentials(username, password);
      if (!result.valid || !result.adminToken || !result.adminUser) {
        clearAdminSession();
        setActiveAdminToken(null);
        setAdminUser(null);
        setIsAuthorizedAdmin(false);
        setAdminAuthError(result.error || 'Invalid username or password.');
        return false;
      }

      setActiveAdminToken(result.adminToken);
      saveAdminSession({
        adminToken: result.adminToken,
        username: result.adminUser.username,
      });
      setAdminUser(result.adminUser);
      setIsAuthorizedAdmin(true);
      return true;
    } catch {
      clearAdminSession();
      setActiveAdminToken(null);
      setAdminUser(null);
      setIsAuthorizedAdmin(false);
      setAdminAuthError('Sign-in failed. Please try again.');
      return false;
    }
  }, []);

  const signOutAdminUser = useCallback(async () => {
    clearAdminSession();
    setActiveAdminToken(null);
    setAdminUser(null);
    setIsAuthorizedAdmin(false);
    setAdminAuthError(null);
  }, []);

  const clearAdminAuthError = useCallback(() => {
    setAdminAuthError(null);
  }, []);

  const setOwnerSession = useCallback((session: OwnerSession | null) => {
    setOwnerSessionState(session);
    if (!session) {
      clearOwnerSession();
      setOwnerCards([]);
      setOwnerEmail(null);
      setOwnerEmailKey(null);
      return;
    }
    setOwnerCards((prev) => {
      if (prev.length === 0) return [session];
      const idx = prev.findIndex((c) => c.cardCode === session.cardCode);
      if (idx === -1) return [...prev, session];
      const next = [...prev];
      next[idx] = session;
      return next;
    });
  }, []);

  const setOwnerAuthSession = useCallback(
    (params: {
      ownerEmail: string;
      emailKey: string;
      cards: OwnerSession[];
      activeCardCode?: string;
    }) => {
      const selected =
        (params.activeCardCode
          ? params.cards.find((c) => c.cardCode === params.activeCardCode)
          : undefined) ||
        params.cards[0] ||
        null;
      setOwnerEmail(params.ownerEmail);
      setOwnerEmailKey(params.emailKey);
      setOwnerCards(params.cards);
      setOwnerSessionState(selected);
      if (selected) {
        saveOwnerSession({
          ownerEmail: params.ownerEmail,
          emailKey: params.emailKey,
          activeCardCode: selected.cardCode,
          cardRefs: params.cards.map((c) => ({
            cardCode: c.cardCode,
            credentialHash: c.credentialHash,
          })),
        });
      } else {
        clearOwnerSession();
      }
    },
    []
  );

  const switchOwnerCard = useCallback(
    (cardCode: string) => {
      setOwnerCards((prev) => {
        const match = prev.find((c) => c.cardCode === cardCode);
        if (match) {
          setOwnerSessionState(match);
          if (ownerEmail && ownerEmailKey) {
            saveOwnerSession({
              ownerEmail,
              emailKey: ownerEmailKey,
              activeCardCode: match.cardCode,
              cardRefs: prev.map((c) => ({
                cardCode: c.cardCode,
                credentialHash: c.credentialHash,
              })),
            });
          }
        }
        return prev;
      });
    },
    [ownerEmail, ownerEmailKey]
  );

  const updateActiveOwnerCard = useCallback(
    (session: OwnerSession, nextEmailKey?: string) => {
      setOwnerSessionState(session);
      const effectiveEmailKey = nextEmailKey || ownerEmailKey;
      const effectiveEmail = ownerEmail || session.vault.ownerEmail || '';
      setOwnerCards((prev) => {
        let next: OwnerSession[];
        if (prev.length === 0) {
          next = [session];
        } else {
          const idx = prev.findIndex((c) => c.cardCode === session.cardCode);
          if (idx === -1) {
            next = [...prev, session];
          } else {
            next = [...prev];
            next[idx] = session;
          }
        }
        if (effectiveEmail && effectiveEmailKey) {
          saveOwnerSession({
            ownerEmail: effectiveEmail,
            emailKey: effectiveEmailKey,
            activeCardCode: session.cardCode,
            cardRefs: next.map((c) => ({
              cardCode: c.cardCode,
              credentialHash: c.credentialHash,
            })),
          });
        }
        return next;
      });
      if (nextEmailKey) {
        setOwnerEmailKey(nextEmailKey);
      }
    },
    [ownerEmail, ownerEmailKey]
  );

  const signOutOwner = useCallback(() => {
    clearOwnerSession();
    setOwnerSessionState(null);
    setOwnerCards([]);
    setOwnerEmail(null);
    setOwnerEmailKey(null);
  }, []);

  return (
    <AuthContext.Provider
      value={{
        adminUser,
        authReady,
        ownerAuthReady,
        isAuthorizedAdmin,
        adminAuthError,
        signInAdmin,
        signOutAdminUser,
        clearAdminAuthError,
        ownerSession,
        setOwnerSession,
        ownerCards,
        ownerEmail,
        ownerEmailKey,
        setOwnerAuthSession,
        switchOwnerCard,
        updateActiveOwnerCard,
        signOutOwner,
        activationDraft,
        setActivationDraft,
        activationResult,
        setActivationResult,
      }}
    >
      {children}
    </AuthContext.Provider>
  );
}

export function useAuth() {
  const ctx = useContext(AuthContext);
  if (!ctx) throw new Error('useAuth must be used inside AuthProvider');
  return ctx;
}
