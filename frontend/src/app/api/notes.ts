import { http } from "./http";
import { refreshSummary } from "./boxes";

export type NoteItem = {
  id: number;
  type: string;
  text_preview: string;
  url: string | null;
  file_name?: string | null;
  mime?: string | null;
  created_at: string; // ISO
  is_pinned: boolean;
  status: string;
  tags: string[];
  suggested_tag: string | null;
  suggested_domain: string | null;
  folder_id?: number | null;
  content_status?: "processing" | "ready" | null;
};

export type NotesListResponse = {
  items: NoteItem[];
  total: number;
  page: number;
  page_size: number;
};

export type ListNotesParams = {
  // legacy grouping (video/audio/photo/etc) — backend supports both `status` and `box`.
  box?: string;

  // status is the canonical filter for list screens: inbox/archived/deleted/active/all
  status?: "inbox" | "archived" | "deleted" | "active" | "all";

  // search & filters
  q?: string;
  tag?: string; // single
  tags?: string[]; // multi
  domains?: string[];
  folder_id?: number | null;
  created_from?: string; // YYYY-MM-DD
  created_to?: string; // YYYY-MM-DD
  pinned?: boolean;

  // pagination
  page?: number;
  page_size?: number;
};

function toCsv(values?: string[]): string | undefined {
  if (!values) return undefined;
  const out = values.map(v => (v ?? "").trim()).filter(Boolean);
  if (!out.length) return undefined;
  // uniq, stable
  const uniq: string[] = [];
  for (const v of out) if (!uniq.includes(v)) uniq.push(v);
  return uniq.join(",");
}

export async function listNotes(
  params: ListNotesParams,
  token: string,
  signal?: AbortSignal
): Promise<NotesListResponse> {
  const page = params.page ?? 1;
  const pageSize = params.page_size ?? 20;

  const qs = new URLSearchParams();
  qs.set("page", String(page));
  qs.set("page_size", String(pageSize));

  if (params.status) qs.set("status", params.status);
  if (params.box) qs.set("box", params.box);

  if (params.q && params.q.trim()) qs.set("q", params.q.trim());

  if (params.tag && params.tag.trim()) qs.set("tag", params.tag.trim());

  const tagsCsv = toCsv(params.tags);
  if (tagsCsv) qs.set("tags", tagsCsv);

  const domainsCsv = toCsv(params.domains);
  if (domainsCsv) qs.set("domains", domainsCsv);

  if (typeof params.folder_id === "number") qs.set("folder_id", String(params.folder_id));

  if (params.created_from) qs.set("created_from", params.created_from);
  if (params.created_to) qs.set("created_to", params.created_to);

  if (typeof params.pinned === "boolean") qs.set("pinned", params.pinned ? "true" : "false");

  return http<NotesListResponse>(`/api/notes?${qs.toString()}`, { signal }, token);
}

export async function getNote(token: string, noteId: number): Promise<NoteItem> {
  return http<NoteItem>(`/api/notes/${noteId}`, {}, token);
}

export async function patchNote(
  noteId: number,
  payload: { tags?: string[] },
  token: string
): Promise<NoteItem> {
  const res = await http<NoteItem>(
    `/api/notes/${noteId}`,
    {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(payload),
    },
    token
  );
  await refreshSummary(token);
  return res;
}

/**
 * Действия над заметками.
 * Эти эндпоинты названы максимально “ожидаемо”.
 * Если ваш backend использует другие URL/методы — поменяете только строки url/method,
 * интерфейсы и импорты по проекту останутся стабильными.
 */

export async function togglePin(
  token: string,
  noteId: number
): Promise<{ is_pinned: boolean }> {
  const res = await http<{ is_pinned: boolean }>(
    `/api/notes/${noteId}/pin/toggle`,
    { method: "POST" },
    token
  );
  await refreshSummary(token);
  return res;
}

export async function archiveNote(token: string, noteId: number): Promise<void> {
  await http<void>(`/api/notes/${noteId}/archive`, { method: "POST" }, token);
  await refreshSummary(token);
}

export async function unarchiveNote(token: string, noteId: number): Promise<void> {
  await http<void>(`/api/notes/${noteId}/unarchive`, { method: "POST" }, token);
  await refreshSummary(token);
}

export async function deleteNote(token: string, noteId: number): Promise<void> {
  await http<void>(`/api/notes/${noteId}`, { method: "DELETE" }, token);
  await refreshSummary(token);
}

export async function restoreNote(token: string, noteId: number): Promise<void> {
  await http<void>(`/api/notes/${noteId}/restore`, { method: "POST" }, token);
  await refreshSummary(token);
}

export async function deleteAll(token: string): Promise<{ deleted: number }> {
  const res = await http<{ deleted: number }>(`/api/me/delete_all`, { method: "POST" }, token);
  await refreshSummary(token);
  return res;
}

export type PurgeDeletedResponse = { purged: number };

export async function purgeDeleted(token: string): Promise<PurgeDeletedResponse> {
  const res = await http<PurgeDeletedResponse>(`/api/me/purge_deleted`, { method: "POST" }, token);
  await refreshSummary(token);
  return res;
}
