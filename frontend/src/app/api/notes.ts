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
  const page = params.page ?? 1;
  const pageSize = params.page_size ?? 50;
  const offset = Math.max(0, (page - 1) * pageSize);

  if (params.tag) {
    const data = await http<any>(
      `/api/boxes/tag/${encodeURIComponent(params.tag)}?limit=${pageSize}&offset=${offset}`,
      {},
      token
    );
    return { items: data.items, total: data.total, page, page_size: pageSize };
  }

  const box = params.box ?? "inbox";
  const data = await http<any>(
    `/api/boxes/${encodeURIComponent(box)}?limit=${pageSize}&offset=${offset}`,
    {},
    token
  );
  return { items: data.items, total: data.total, page, page_size: pageSize };
}

export async function patchNote(
  noteId: number,
  payload: { tags?: string[] },
  token: string
): Promise<NoteItem> {
  throw new Error(
    `PATCH /api/notes/${noteId} is not supported by the backend. Tried payload: ${JSON.stringify(payload)}`
  );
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
  return http<{ is_pinned: boolean }>(
    `/api/notes/${noteId}/pin/toggle`,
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
    `/api/notes/${noteId}`,
    { method: "DELETE" },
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
    `/api/me/delete_all`,
    { method: "POST" },
    token
  );
}

export type PurgeDeletedResponse = { purged: number };

export async function purgeDeleted(token: string): Promise<PurgeDeletedResponse> {
  return http<PurgeDeletedResponse>(
    `/api/me/purge_deleted`,
    { method: "POST" },
    token
  );
}
