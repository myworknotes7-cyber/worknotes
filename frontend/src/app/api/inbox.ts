import { http } from "./http";

export type Note = {
  id: number;
  type: "text"|"link"|"photo"|"document"|"voice"|"audio"|"video"|"other";
  text_preview: string;
  url?: string|null;
  created_at: string;
  is_pinned: boolean;
  status: string;
  tags: string[];
  suggested_tag?: string | null;
  suggested_domain?: string | null;
};
export type InboxNextResponse = { note: Note | null; remaining_count: number };
export type AutoSortStats = { total: number; video: number; audio: number; photo: number; document: number; linkfile: number };

export async function inboxNext(token: string, excludeIds: number[]) {
  const qs = excludeIds.length ? `?exclude=${excludeIds.join(",")}` : "";
  return http<InboxNextResponse>(`/api/inbox/next${qs}`, {}, token);
}

export async function inboxAutoSort(token: string) {
  return http<AutoSortStats>(`/api/inbox/auto_sort`, { method: "POST" }, token);
}
