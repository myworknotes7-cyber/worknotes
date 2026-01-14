import { http } from "./http";
import { refreshSummary } from "./boxes";

export type Tag = { id: number; name: string };
export type TagsPage = { items: Tag[]; total: number; limit: number; offset: number };

export async function recentTags(token: string, limit = 10) {
  return http<Tag[]>(`/api/tags/recent?limit=${limit}`, {}, token);
}

export async function listTags(token: string, q: string, limit = 30, offset = 0) {
  const qs = new URLSearchParams();
  if (q.trim()) qs.set("query", q.trim());
  qs.set("limit", String(limit));
  qs.set("offset", String(offset));
  return http<TagsPage>(`/api/tags?${qs.toString()}`, {}, token);
}

export async function addTag(token: string, noteId: number, tagName: string) {
  const res = await http<{ok:boolean}>(`/api/notes/${noteId}/tags`, {
    method: "POST",
    body: JSON.stringify({ tag_name: tagName })
  }, token);
  await refreshSummary(token);
  return res;
}

export async function removeTag(token: string, noteId: number, tagName: string) {
  const res = await http<{ok:boolean}>(`/api/notes/${noteId}/tags/remove`, {
    method: "POST",
    body: JSON.stringify({ tag_name: tagName })
  }, token);
  await refreshSummary(token);
  return res;
}
