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

export async function listDomainRules(token: string) {
  return http<DomainRule[]>(`/api/me/domain_rules`, {}, token);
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
  return http<PinnedDomainFolder[]>(`/api/domains/pinned`, {}, token);
}
