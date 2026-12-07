import { useCallback, useState } from "react";
import { type AuthUser, loginUser, logoutAllSessions, logoutSession, refreshSession } from "./auth.ts";

export function useAuth() {
  const [token, setToken] = useState<string | null>(null);
  const [user, setUser] = useState<AuthUser | null>(null);
  const [loading, setLoading] = useState(false);

  const login = useCallback(async (identifier: string, password: string) => {
    setLoading(true);
    try {
      const res = await loginUser(identifier, password);
      setToken(res.accessToken);
      setUser(res.user ?? null);
      return res.accessToken;
    } finally {
      setLoading(false);
    }
  }, []);

  const refresh = useCallback(async () => {
    const res = await refreshSession();
    setToken(res.accessToken);
    return res.accessToken;
  }, []);

  const logout = useCallback(async (allDevices = false) => {
    try {
      if (allDevices && token) {
        await logoutAllSessions(token);
      } else {
        await logoutSession(token);
      }
    } finally {
      setToken(null);
      setUser(null);
    }
  }, [token]);

  return { token, user, loading, login, refresh, logout };
}
