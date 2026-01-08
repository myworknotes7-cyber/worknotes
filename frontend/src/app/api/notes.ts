import { http } from "./http";

export async function togglePin(token: string, noteId: number) {
  return http<{is_pinned:boolean}>(`/api/notes/${noteId}/pin/toggle`, { method: "POST" }, token);
}
export async function archiveNote(token: string, noteId: number) {
  return http<{ok:boolean}>(`/api/notes/${noteId}/archive`, { method: "POST" }, token);
}
export async function unarchiveNote(token: string, noteId: number) {
  return http<{ok:boolean}>(`/api/notes/${noteId}/unarchive`, { method: "POST" }, token);
}
export async function deleteNote(token: string, noteId: number) {
  return http<{ok:boolean}>(`/api/notes/${noteId}`, { method: "DELETE" }, token);
}
export async function restoreNote(token: string, noteId: number) {
  return http<{ok:boolean}>(`/api/notes/${noteId}/restore`, { method: "POST" }, token);
}
export async function deleteAll(token: string) {
  return http<{ok:boolean}>(`/api/me/delete_all`, { method: "POST" }, token);
}
export async function purgeDeleted(token: string) {
  return http<{ok:boolean; purged:number}>(`/api/me/purge_deleted`, { method: "POST" }, token);
}
