import { http } from "./http";

export type DomainRule = {
  id: number;
  domain: string;
  mode: "auto" | "suggest" | "manual";
  tag_name: string;
  include_subdomains: boolean;
  is_pinned: boolean;
  created_at: string;
};

export type PinnedDomainFolder = {
  id: number;
  domain: string;
  tag_name: string;
  count: number;
};

const PINNED_CACHE_TTL_MS = 60_000;
let pinnedCache: { value?: PinnedDomainFolder[]; ts: number; token?: string; inflight?: Promise<PinnedDomainFolder[]> } = {
  ts: 0,
};

export function invalidatePinnedDomainsCache() {
  pinnedCache = { ts: 0 };
}

export async function listDomainRules(token: string) {
  return http<DomainRule[]>(`/api/me/domain_rules`, {}, token);
}

export async function listDomains(token: string): Promise<string[]> {
  const rules = await listDomainRules(token);
  const names = rules.map((rule) => rule.domain).filter(Boolean);
  return Array.from(new Set(names)).sort();
}

export async function createDomainRule(token: string, body: Omit<DomainRule, "id" | "created_at">) {
  return http<DomainRule>(`/api/me/domain_rules`, { method: "POST", body: JSON.stringify(body) }, token);
}

export async function updateDomainRule(token: string, id: number, body: Omit<DomainRule, "id" | "created_at">) {
  return http<DomainRule>(`/api/me/domain_rules/${id}`, { method: "PUT", body: JSON.stringify(body) }, token);
}

export async function deleteDomainRule(token: string, id: number) {
  return http<{ok:boolean}>(`/api/me/domain_rules/${id}`, { method: "DELETE" }, token);
}

export async function pinnedDomains(token: string) {
  const now = Date.now();
  if (pinnedCache.token !== token) {
    pinnedCache = { ts: 0, token };
  }
  if (pinnedCache.value && now - pinnedCache.ts < PINNED_CACHE_TTL_MS) {
    return pinnedCache.value;
  }
  if (pinnedCache.inflight) return pinnedCache.inflight;

  pinnedCache.token = token;
  pinnedCache.inflight = http<PinnedDomainFolder[]>(`/api/domains/pinned`, {}, token)
    .then((res) => {
      pinnedCache.value = res;
      pinnedCache.ts = Date.now();
      pinnedCache.token = token;
      return res;
    })
    .finally(() => {
      pinnedCache.inflight = undefined;
    });
  return pinnedCache.inflight;
}
