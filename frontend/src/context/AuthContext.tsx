import React, { createContext, useCallback, useContext, useEffect, useMemo, useState } from "react";
import { extractApiErrorMessage, fetchAuthStatus, loginAdmin, setAuthToken } from "../api/client";

const STORAGE_KEY = "omni.adminToken";

function readStored(): string | null {
  try {
    return window.sessionStorage.getItem(STORAGE_KEY);
  } catch {
    return null;
  }
}
function writeStored(token: string | null): void {
  try {
    if (token) window.sessionStorage.setItem(STORAGE_KEY, token);
    else window.sessionStorage.removeItem(STORAGE_KEY);
  } catch {
    /* storage unavailable: token lives in memory only */
  }
}

interface AuthValue {
  authConfigured: boolean | null;
  isAdmin: boolean;
  login: (username: string, password: string) => Promise<string | null>; // returns error message or null
  logout: () => void;
}

const AuthContext = createContext<AuthValue | null>(null);

export const AuthProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const [token, setToken] = useState<string | null>(() => {
    const t = readStored();
    setAuthToken(t);
    return t;
  });
  const [authConfigured, setAuthConfigured] = useState<boolean | null>(null);

  useEffect(() => {
    const ctrl = new AbortController();
    fetchAuthStatus(ctrl.signal)
      .then((s) => setAuthConfigured(s.auth_configured))
      .catch(() => setAuthConfigured(null));
    return () => ctrl.abort();
  }, []);

  const login = useCallback(async (username: string, password: string) => {
    try {
      const res = await loginAdmin(username, password);
      setAuthToken(res.access_token);
      writeStored(res.access_token);
      setToken(res.access_token);
      return null;
    } catch (err) {
      return extractApiErrorMessage(err);
    }
  }, []);

  const logout = useCallback(() => {
    setAuthToken(null);
    writeStored(null);
    setToken(null);
  }, []);

  const value = useMemo(
    () => ({ authConfigured, isAdmin: token !== null, login, logout }),
    [authConfigured, token, login, logout]
  );
  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
};

export function useAuth(): AuthValue {
  const ctx = useContext(AuthContext);
  if (!ctx) throw new Error("useAuth must be used inside AuthProvider");
  return ctx;
}
