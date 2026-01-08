import { http } from "./http";

export type Subscription = {
  provider: string;
  plan: string;
  status: string;
  current_period_end?: string | null;
};

export type TributeLinks = {
  telegram_url?: string | null;
  web_url?: string | null;
};

export async function getSubscription(token: string): Promise<Subscription> {
  return http<Subscription>("/api/me/subscription", {
    headers: { Authorization: `Bearer ${token}` },
  });
}

export async function getTributeLinks(token: string): Promise<TributeLinks> {
  return http<TributeLinks>("/api/billing/tribute/links", {
    headers: { Authorization: `Bearer ${token}` },
  });
}
