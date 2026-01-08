import { http } from "./http";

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
  return http<{ok:boolean}>(`/api/notes/${noteId}/tags`, {
    method: "POST",
    body: JSON.stringify({ tag_name: tagName })
  }, token);
}

export async function removeTag(token: string, noteId: number, tagName: string) {
  return http<{ok:boolean}>(`/api/notes/${noteId}/tags/remove`, {
    method: "POST",
    body: JSON.stringify({ tag_name: tagName })
  }, token);
}
