import { http } from "./http";

export type ObservedPatternSuggestion = {
  id: number;
  file_kind: string;
  action: "move_to_domain" | "move_to_inbox" | "delete";
  target: { id: string; title: string };
  count: number;
};

export async function getObservedPatternSuggestion(
  token: string
): Promise<ObservedPatternSuggestion | null> {
  const data = await http<ObservedPatternSuggestion | null>(
    "/api/observed-patterns/suggestion",
    { method: "GET" },
    token
  );
  if (!data || typeof (data as any).id !== "number") return null;
  return data;
}

export async function acceptObservedPattern(
  token: string,
  id: number
): Promise<void> {
  await http(
    `/api/observed-patterns/${id}/accept`,
    { method: "POST" },
    token
  );
}

export async function dismissObservedPattern(
  token: string,
  id: number
): Promise<void> {
  await http(
    `/api/observed-patterns/${id}/dismiss`,
    { method: "POST" },
    token
  );
}

export async function ignoreObservedPattern(
  token: string,
  id: number
): Promise<void> {
  await http(
    `/api/observed-patterns/${id}/ignore`,
    { method: "POST" },
    token
  );
}
