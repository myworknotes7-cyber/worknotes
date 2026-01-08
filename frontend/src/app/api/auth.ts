import { http, setToken } from "./http";

export type AuthResponse = { access_token: string; user: { id: number; locale: string } };

declare global {
  interface Window {
    Telegram?: any;
  }
}

/**
 * Performs login and persists JWT to localStorage via setToken().
 * - If running inside Telegram WebApp: uses initData signature flow.
 * - Otherwise (local dev in browser): uses /api/dev/token (requires DEV_MODE=1 on backend).
 */
export async function login(): Promise<AuthResponse> {
  const tg = window.Telegram?.WebApp;

  const res = await (tg?.initData && tg.initData.length > 0
    ? http<AuthResponse>("/api/auth/telegram-webapp", {
        method: "POST",
        body: JSON.stringify({ init_data: tg.initData }),
      })
    : http<AuthResponse>("/api/dev/token", { method: "POST" }));

  // Persist token for subsequent authorized calls
  setToken(res.access_token);

  return res;
}
