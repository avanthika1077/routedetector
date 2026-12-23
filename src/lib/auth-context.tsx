import React, { createContext, useCallback, useContext, useEffect, useRef, useState } from 'react';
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
  // Signed workspace bearer token stays strictly in JS memory (never localStorage/sessionStorage)
  const sessionTokenRef = useRef<string | null>(null);
  const bootstrapPromiseRef = useRef<Promise<string | null> | null>(null);

  const ensureWorkspaceSession = useCallback(async (): Promise<string | null> => {
    if (sessionTokenRef.current) return sessionTokenRef.current;
    if (bootstrapPromiseRef.current) return bootstrapPromiseRef.current;

    const promise = (async () => {
      try {
        const res = await fetch('/api/auth/demo', { method: 'POST' });
        if (!res.ok) return null;
        const data = (await res.json()) as { token: string; user: UserProfileDTO };
        sessionTokenRef.current = data.token;
        setUser(data.user);

        const meRes = await fetch('/api/me', {
          headers: { Authorization: `Bearer ${data.token}` },
        });
        if (meRes.ok) {
          const meData = (await meRes.json()) as { user: UserProfileDTO; providers: ProviderStatus };
          setUser(meData.user);
          setProviders(meData.providers);
        }
        return data.token;
      } catch (err) {
        console.error('Failed initializing workspace session:', err);
        return null;
      } finally {
        setLoading(false);
        bootstrapPromiseRef.current = null;
      }
    })();

    bootstrapPromiseRef.current = promise;
    return promise;
  }, []);

  useEffect(() => {
    ensureWorkspaceSession();
  }, [ensureWorkspaceSession]);

  const authFetch = useCallback(
    async (input: string, init: RequestInit = {}): Promise<Response> => {
      const token = await ensureWorkspaceSession();
      if (!token) {
        throw new Error('Could not connect to workspace.');
      }
      const headers = new Headers(init.headers);
      headers.set('Authorization', `Bearer ${token}`);
      if (typeof init.body === 'string' && !headers.has('Content-Type')) {
        headers.set('Content-Type', 'application/json');
      }
      return fetch(input, { ...init, headers });
    },
    [ensureWorkspaceSession],
  );

  const refreshProfile = useCallback(async () => {
    try {
      const res = await authFetch('/api/me');
      if (res.ok) {
        const data = (await res.json()) as { user: UserProfileDTO; providers: ProviderStatus };
        setUser(data.user);
        setProviders(data.providers);
      }
    } catch {
      // Keep existing state on transient errors
    }
  }, [authFetch]);

  return (
    <AuthContext.Provider
      value={{
        user,
        providers,
        loading,
        isAuthenticated: Boolean(user),
        authFetch,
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
