export const API_BASE = import.meta.env.VITE_API_BASE ?? ""; // empty => same-origin (use Vite proxy)

const TOKEN_KEY = "worknotes_token";

export function getToken(): string | null {
  try { return localStorage.getItem(TOKEN_KEY); } catch { return null; }
}

export function setToken(token: string | null) {
  try {
    if (!token) localStorage.removeItem(TOKEN_KEY);
    else localStorage.setItem(TOKEN_KEY, token);
  } catch {
    // ignore
  }
}

export class HttpError extends Error {
  status: number;
  detail?: string;
  body?: any;
  constructor(status: number, message: string, detail?: string, body?: any) {
    super(message);
    this.name = "HttpError";
    this.status = status;
    this.detail = detail;
    this.body = body;
  }
}

async function safeReadJson(res: Response): Promise<any> {
  try {
    const txt = await res.text();
    if (!txt) return null;
    return JSON.parse(txt);
  } catch {
    return { raw: await res.text().catch(() => "") };
  }
}

function shouldAttachAuth(path: string): boolean {
  // token endpoints must be called without Authorization header
  if (path.startsWith("/api/auth/")) return false;
  if (path === "/api/dev/token") return false;
  return true;
}

export async function http<T>(
  path: string,
  opts: RequestInit & { auth?: boolean } = {},
  token?: string
): Promise<T> {
  const p = path.startsWith("/") ? path : `/${path}`;
  const base = API_BASE.endsWith("/") ? API_BASE.slice(0, -1) : API_BASE;
  const url = base ? `${base}${p}` : p;

  const tok = token ?? getToken();

  const headers: Record<string, string> = {
    "Content-Type": "application/json",
    ...(opts.headers as any),
  };

  const authAllowed = opts.auth !== false && shouldAttachAuth(p);
  if (authAllowed && tok && !headers["Authorization"]) {
    headers["Authorization"] = `Bearer ${tok}`;
  }

  const res = await fetch(url, { ...opts, headers });

  if (!res.ok) {
    const body = await safeReadJson(res);
    const detail = body?.detail;
    const msg =
      (typeof detail === "string" && detail) ||
      body?.raw ||
      `HTTP ${res.status}`;
    throw new HttpError(res.status, msg, typeof detail === "string" ? detail : undefined, body);
  }

  if (res.status === 204) return {} as T;

  const txt = await res.text();
  if (!txt) return {} as T;
  return JSON.parse(txt) as T;
}
