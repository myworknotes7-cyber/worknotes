import { http } from "./http";

export type NoteItem = {
  id: number;
  type: string;
  text_preview: string;
  url: string | null;
  created_at: string; // ISO
  is_pinned: boolean;
  status: string;
  tags: string[];
  suggested_tag: string | null;
  suggested_domain: string | null;
};

export type NotesListResponse = {
  items: NoteItem[];
  total: number;
  page: number;
  page_size: number;
};

export async function listNotes(
  params: {
    box?: string;
    tag?: string;
    page?: number;
    page_size?: number;
  },
  token: string
): Promise<NotesListResponse> {
  const usp = new URLSearchParams();
  if (params.box) usp.set("box", params.box);
  if (params.tag) usp.set("tag", params.tag);
  usp.set("page", String(params.page ?? 1));
  usp.set("page_size", String(params.page_size ?? 50));

  return http<NotesListResponse>(`/api/notes?${usp.toString()}`, {}, token);
}

export async function patchNote(
  noteId: number,
  payload: { tags?: string[] },
  token: string
): Promise<NoteItem> {
  return http<NoteItem>(
    `/api/notes/${noteId}`,
    {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(payload),
    },
    token
  );
}

/**
 * Действия над заметками.
 * Эти эндпоинты названы максимально “ожидаемо”.
 * Если ваш backend использует другие URL/методы — поменяете только строки url/method,
 * интерфейсы и импорты по проекту останутся стабильными.
 */

export async function togglePin(token: string, noteId: number): Promise<NoteItem> {
  return http<NoteItem>(
    `/api/notes/${noteId}/toggle_pin`,
    { method: "POST" },
    token
  );
}

export async function archiveNote(token: string, noteId: number): Promise<void> {
  await http<void>(
    `/api/notes/${noteId}/archive`,
    { method: "POST" },
    token
  );
}

export async function unarchiveNote(token: string, noteId: number): Promise<void> {
  await http<void>(
    `/api/notes/${noteId}/unarchive`,
    { method: "POST" },
    token
  );
}

export async function deleteNote(token: string, noteId: number): Promise<void> {
  await http<void>(
    `/api/notes/${noteId}/delete`,
    { method: "POST" },
    token
  );
}

export async function restoreNote(token: string, noteId: number): Promise<void> {
  await http<void>(
    `/api/notes/${noteId}/restore`,
    { method: "POST" },
    token
  );
}

export async function deleteAll(token: string): Promise<void> {
  await http<void>(
    `/api/notes/delete_all`,
    { method: "POST" },
    token
  );
}

export type PurgeDeletedResponse = { purged: number };

export async function purgeDeleted(token: string): Promise<PurgeDeletedResponse> {
  return http<PurgeDeletedResponse>(
    `/api/notes/purge_deleted`,
    { method: "POST" },
    token
  );
}
