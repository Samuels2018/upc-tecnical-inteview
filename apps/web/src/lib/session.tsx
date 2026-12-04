'use client';

import type { JwtPayload } from '@upc/contracts';
/**
 * Session layer: JWT stored in `localStorage` (brief requirement), restored on
 * mount and cleared on logout or on a 401 from the API.
 */
import { createContext, useCallback, useContext, useEffect, useMemo, useState } from 'react';
import { login as apiLogin, decodeJwtPayload } from './api';

const TOKEN_KEY = 'upc_access_token';

export interface SessionState {
  token: string | null;
  user: JwtPayload | null;
  isLoading: boolean;
  login: (username: string, password: string) => Promise<void>;
  logout: () => void;
  /** Clear the session after the API rejects the token (401). */
  handleUnauthorized: () => void;
}

const SessionContext = createContext<SessionState | null>(null);

function readStoredToken(): string | null {
  if (typeof window === 'undefined') return null;
  try {
    return window.localStorage.getItem(TOKEN_KEY);
  } catch {
    return null;
  }
}

function writeStoredToken(token: string | null): void {
  if (typeof window === 'undefined') return;
  try {
    if (token === null) {
      window.localStorage.removeItem(TOKEN_KEY);
    } else {
      window.localStorage.setItem(TOKEN_KEY, token);
    }
  } catch {
    // Private mode / storage disabled: session lives in memory only.
  }
}

export function SessionProvider({ children }: { children: React.ReactNode }) {
  const [token, setToken] = useState<string | null>(null);
  const [isLoading, setIsLoading] = useState(true);

  // Restore the session once on mount.
  useEffect(() => {
    const stored = readStoredToken();
    setToken(stored);
    setIsLoading(false);
  }, []);

  const login = useCallback(async (username: string, password: string) => {
    const response = await apiLogin(username, password);
    writeStoredToken(response.accessToken);
    setToken(response.accessToken);
  }, []);

  const logout = useCallback(() => {
    writeStoredToken(null);
    setToken(null);
  }, []);

  const handleUnauthorized = useCallback(() => {
    writeStoredToken(null);
    setToken(null);
  }, []);

  const user = useMemo(() => (token ? decodeJwtPayload(token) : null), [token]);

  const value = useMemo<SessionState>(
    () => ({ token, user, isLoading, login, logout, handleUnauthorized }),
    [token, user, isLoading, login, logout, handleUnauthorized],
  );

  return <SessionContext.Provider value={value}>{children}</SessionContext.Provider>;
}

export function useSession(): SessionState {
  const context = useContext(SessionContext);

  if (!context) {
    throw new Error('useSession must be used inside <SessionProvider>');
  }

  return context;
}
