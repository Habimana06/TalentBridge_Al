import { createContext, useContext, useEffect, useMemo, useState } from "react";
import { setAuthToken } from "../services/api";

const AuthContext = createContext(null);

const STORAGE_KEY = "talentbridge.session.v1";

function extractToken(session) {
  if (!session || typeof session !== "object") return null;
  return session.token || session.accessToken || session.jwt || null;
}

function normalizeSession(rawSession) {
  if (!rawSession || typeof rawSession !== "object") return null;
  const token = extractToken(rawSession);
  const user = rawSession.user;
  if (!token || !user) return null;
  return { ...rawSession, token };
}

export function AuthProvider({ children }) {
  const [session, setSession] = useState(() => {
    try {
      const raw = localStorage.getItem(STORAGE_KEY);
      return raw ? normalizeSession(JSON.parse(raw)) : null;
    } catch {
      return null;
    }
  });

  useEffect(() => {
    setAuthToken(extractToken(session));
    try {
      if (session) localStorage.setItem(STORAGE_KEY, JSON.stringify(session));
      else localStorage.removeItem(STORAGE_KEY);
    } catch {
      // ignore storage errors (private mode, quota, etc.)
    }
  }, [session]);

  const login = (payload) => {
    setSession(normalizeSession(payload));
  };

  const logout = () => {
    setSession(null);
  };

  const value = useMemo(() => ({ session, login, logout }), [session]);

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}

export function useAuth() {
  const ctx = useContext(AuthContext);
  if (!ctx) throw new Error("useAuth must be used inside AuthProvider");
  return ctx;
}
