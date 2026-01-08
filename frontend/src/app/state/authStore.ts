import { useEffect, useState } from "react";
import { login, type AuthResponse } from "../api/auth";
import { getToken, setToken } from "../api/http";

/**
 * React 18 StrictMode (dev) intentionally double-invokes effects.
 * To avoid double login/token calls we:
 * - short-circuit if a token already exists in localStorage
 * - use a module-level in-flight promise so repeated mounts share one request
 */

let inFlightLogin: Promise<AuthResponse> | null = null;

function ensureLogin(): Promise<AuthResponse> {
  if (!inFlightLogin) {
    inFlightLogin = login().finally(() => {
      inFlightLogin = null;
    });
  }
  return inFlightLogin;
}

export function useAuth() {
  const [token, setTokenState] = useState<string | null>(() => getToken());
  const [locale, setLocale] = useState<string>(() => "ru");
  const [loading, setLoading] = useState<boolean>(true);

  useEffect(() => {
    let cancelled = false;

    (async () => {
      const existing = getToken();
      if (existing) {
        if (!cancelled) {
          setTokenState(existing);
          setLoading(false);
        }
        return;
      }

      try {
        const res = await ensureLogin();
        if (cancelled) return;

        setToken(res.access_token);
        setTokenState(res.access_token);
        setLocale(res.user?.locale ?? "ru");
      } catch {
        if (cancelled) return;

        setToken(null);
        setTokenState(null);
      } finally {
        if (!cancelled) setLoading(false);
      }
    })();

    return () => {
      cancelled = true;
    };
  }, []);

  return { token, loading, locale };
}
