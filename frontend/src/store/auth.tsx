// Auth state — React context, no state library.
//
// Holds the JWT (localStorage) and the current user. On mount, if a token
// is stored, /api/v1/auth/me is called to validate it; an invalid/expired
// token is dropped silently so the user lands on the login page instead
// of seeing a stale session.

"use client";

import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useState,
  type ReactNode,
} from "react";
import {
  ApiError,
  getMe,
  getToken,
  login as apiLogin,
  logout as apiLogout,
} from "@/services/api";
import type { User } from "@/types";

interface AuthContextValue {
  user: User | null;
  /** True while the stored token is being validated on first load. */
  loading: boolean;
  /** Last login error message, or null. */
  error: string | null;
  login: (identifier: string, password: string) => Promise<boolean>;
  logout: () => void;
  clearError: () => void;
}

const AuthContext = createContext<AuthContextValue | null>(null);

export function AuthProvider({ children }: { children: ReactNode }) {
  const [user, setUser] = useState<User | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    let cancelled = false;
    async function validate() {
      if (!getToken()) {
        setLoading(false);
        return;
      }
      try {
        const me = await getMe();
        if (!cancelled) setUser(me);
      } catch (err) {
        // 401/501/unreachable: the stored token is not usable. Drop it so
        // the user can sign in again; do not surface a blocking error here.
        if (err instanceof ApiError && err.status === 401) apiLogout();
        if (!cancelled) setUser(null);
      } finally {
        if (!cancelled) setLoading(false);
      }
    }
    void validate();
    return () => {
      cancelled = true;
    };
  }, []);

  const login = useCallback(
    async (identifier: string, password: string): Promise<boolean> => {
      setError(null);
      try {
        await apiLogin({ identifier, password });
        const me = await getMe();
        setUser(me);
        return true;
      } catch (err) {
        if (err instanceof ApiError) setError(err.message);
        else setError("Login failed — please try again.");
        return false;
      }
    },
    [],
  );

  const logout = useCallback(() => {
    apiLogout();
    setUser(null);
  }, []);

  const clearError = useCallback(() => setError(null), []);

  const value = useMemo<AuthContextValue>(
    () => ({ user, loading, error, login, logout, clearError }),
    [user, loading, error, login, logout, clearError],
  );

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}

export function useAuth(): AuthContextValue {
  const ctx = useContext(AuthContext);
  if (!ctx) throw new Error("useAuth must be used inside <AuthProvider>");
  return ctx;
}
