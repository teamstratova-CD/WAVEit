import React, { createContext, useCallback, useContext, useEffect, useState } from 'react';
import { testFirestoreConnection } from '../lib/firebase';
import type { OwnerVault, PublicRedirect } from '../types/waveit';
import {
  setActiveAdminToken,
  verifyAdminCredentials,
  type AdminSessionUser,
} from '../utils/adminAuth';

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
  // Kept strictly in memory (never written to localStorage/sessionStorage)
  const [adminUser, setAdminUser] = useState<AdminSessionUser | null>(null);
  const [authReady, setAuthReady] = useState(false);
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

  useEffect(() => {
    testFirestoreConnection();
    setAuthReady(true);
    return () => {
      setActiveAdminToken(null);
    };
  }, []);

  const signInAdmin = useCallback(async (username: string, password: string) => {
    setAdminAuthError(null);
    try {
      const result = await verifyAdminCredentials(username, password);
      if (!result.valid || !result.adminToken || !result.adminUser) {
        setActiveAdminToken(null);
        setAdminUser(null);
        setIsAuthorizedAdmin(false);
        setAdminAuthError(result.error || 'Invalid username or password.');
        return false;
      }

      setActiveAdminToken(result.adminToken);
      setAdminUser(result.adminUser);
      setIsAuthorizedAdmin(true);
      return true;
    } catch {
      setActiveAdminToken(null);
      setAdminUser(null);
      setIsAuthorizedAdmin(false);
      setAdminAuthError('Sign-in failed. Please try again.');
      return false;
    }
  }, []);

  const signOutAdminUser = useCallback(async () => {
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
      setOwnerEmail(params.ownerEmail);
      setOwnerEmailKey(params.emailKey);
      setOwnerCards(params.cards);
      const selected =
        (params.activeCardCode
          ? params.cards.find((c) => c.cardCode === params.activeCardCode)
          : undefined) ||
        params.cards[0] ||
        null;
      setOwnerSessionState(selected);
    },
    []
  );

  const switchOwnerCard = useCallback(
    (cardCode: string) => {
      setOwnerCards((prev) => {
        const match = prev.find((c) => c.cardCode === cardCode);
        if (match) setOwnerSessionState(match);
        return prev;
      });
    },
    []
  );

  const updateActiveOwnerCard = useCallback(
    (session: OwnerSession, nextEmailKey?: string) => {
      setOwnerSessionState(session);
      setOwnerCards((prev) => {
        if (prev.length === 0) return [session];
        const idx = prev.findIndex((c) => c.cardCode === session.cardCode);
        if (idx === -1) return [...prev, session];
        const next = [...prev];
        next[idx] = session;
        return next;
      });
      if (nextEmailKey) {
        setOwnerEmailKey(nextEmailKey);
      }
    },
    []
  );

  const signOutOwner = useCallback(() => {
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
