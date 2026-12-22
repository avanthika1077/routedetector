import React, { createContext, useCallback, useContext, useEffect, useRef, useState } from 'react';
import { onAuthStateChanged } from 'firebase/auth';
import {
  firebaseAuth,
  loginWithEmail,
  loginWithGooglePopup,
  logoutFirebase,
  registerWithEmail,
  requestPasswordReset,
} from './firebase.ts';
import type { UserProfileDTO } from './types.ts';

export interface ProviderStatus {
  googleMapsClientConfigured: boolean;
  googleMapsServerConfigured: boolean;
  geminiConfigured: boolean;
  databaseConfigured: boolean;
}

interface AuthContextValue {
  user: UserProfileDTO | null;
  providers: ProviderStatus;
  loading: boolean;
  isAuthenticated: boolean;
  authFetch: (input: string, init?: RequestInit) => Promise<Response>;
  signInDemo: () => Promise<void>;
  signInGoogle: () => Promise<void>;
  signInEmail: (email: string, password: string) => Promise<void>;
  signUpEmail: (name: string, email: string, password: string) => Promise<void>;
  resetPassword: (email: string) => Promise<void>;
  signOutUser: () => Promise<void>;
  refreshProfile: () => Promise<void>;
  setUser: (u: UserProfileDTO | null) => void;
}

const DEFAULT_PROVIDERS: ProviderStatus = {
  googleMapsClientConfigured: Boolean(import.meta.env.VITE_GOOGLE_MAPS_API_KEY),
  googleMapsServerConfigured: false,
  geminiConfigured: false,
  databaseConfigured: true,
};

const AuthContext = createContext<AuthContextValue | null>(null);

export function AuthProvider({ children }: { children: React.ReactNode }) {
  const [user, setUser] = useState<UserProfileDTO | null>(null);
  const [providers, setProviders] = useState<ProviderStatus>(DEFAULT_PROVIDERS);
  const [loading, setLoading] = useState(true);
  // Demo session token stays strictly in JS memory (never localStorage/sessionStorage)
  const demoTokenRef = useRef<string | null>(null);

  const getBearerToken = useCallback(async (): Promise<string | null> => {
    if (demoTokenRef.current) return demoTokenRef.current;
    await firebaseAuth.authStateReady();
    if (firebaseAuth.currentUser) {
      return firebaseAuth.currentUser.getIdToken();
    }
    return null;
  }, []);

  const authFetch = useCallback(
    async (input: string, init: RequestInit = {}): Promise<Response> => {
      const token = await getBearerToken();
      if (!token) {
        throw new Error('Please sign in to continue.');
      }
      const headers = new Headers(init.headers);
      headers.set('Authorization', `Bearer ${token}`);
      if (typeof init.body === 'string' && !headers.has('Content-Type')) {
        headers.set('Content-Type', 'application/json');
      }
      return fetch(input, { ...init, headers });
    },
    [getBearerToken],
  );

  const refreshProfile = useCallback(async () => {
    try {
      const res = await authFetch('/api/me');
      if (res.ok) {
        const data = (await res.json()) as { user: UserProfileDTO; providers: ProviderStatus };
        setUser(data.user);
        setProviders(data.providers);
      } else {
        setUser(null);
      }
    } catch {
      setUser(null);
    }
  }, [authFetch]);

  useEffect(() => {
    const unsub = onAuthStateChanged(firebaseAuth, async (fbUser) => {
      if (fbUser) {
        demoTokenRef.current = null;
        try {
          const token = await fbUser.getIdToken();
          const res = await fetch('/api/me', {
            headers: { Authorization: `Bearer ${token}` },
          });
          if (res.ok) {
            const data = (await res.json()) as { user: UserProfileDTO; providers: ProviderStatus };
            setUser(data.user);
            setProviders(data.providers);
          }
        } catch (err) {
          console.error('Failed loading user profile:', err);
        }
      } else if (!demoTokenRef.current) {
        setUser(null);
      }
      setLoading(false);
    });
    return () => unsub();
  }, []);

  const signInDemo = useCallback(async () => {
    const res = await fetch('/api/auth/demo', { method: 'POST' });
    if (!res.ok) {
      const data = (await res.json().catch(() => ({}))) as { error?: string };
      throw new Error(data.error || 'Could not start demo session.');
    }
    const data = (await res.json()) as { token: string; user: UserProfileDTO };
    demoTokenRef.current = data.token;
    setUser(data.user);
    // Refresh provider status in background
    fetch('/api/me', { headers: { Authorization: `Bearer ${data.token}` } })
      .then((r) => (r.ok ? r.json() : null))
      .then((d: { providers?: ProviderStatus } | null) => {
        if (d?.providers) setProviders(d.providers);
      })
      .catch(() => undefined);
  }, []);

  const signInGoogle = useCallback(async () => {
    demoTokenRef.current = null;
    await loginWithGooglePopup();
    await refreshProfile();
  }, [refreshProfile]);

  const signInEmail = useCallback(
    async (email: string, password: string) => {
      demoTokenRef.current = null;
      await loginWithEmail(email, password);
      await refreshProfile();
    },
    [refreshProfile],
  );

  const signUpEmail = useCallback(
    async (name: string, email: string, password: string) => {
      demoTokenRef.current = null;
      await registerWithEmail(name, email, password);
      await refreshProfile();
    },
    [refreshProfile],
  );

  const resetPassword = useCallback(async (email: string) => {
    await requestPasswordReset(email);
  }, []);

  const signOutUser = useCallback(async () => {
    demoTokenRef.current = null;
    setUser(null);
    if (firebaseAuth.currentUser) {
      await logoutFirebase();
    }
  }, []);

  return (
    <AuthContext.Provider
      value={{
        user,
        providers,
        loading,
        isAuthenticated: Boolean(user),
        authFetch,
        signInDemo,
        signInGoogle,
        signInEmail,
        signUpEmail,
        resetPassword,
        signOutUser,
        refreshProfile,
        setUser,
      }}
    >
      {children}
    </AuthContext.Provider>
  );
}

export function useAuth(): AuthContextValue {
  const ctx = useContext(AuthContext);
  if (!ctx) throw new Error('useAuth must be used inside AuthProvider');
  return ctx;
}
