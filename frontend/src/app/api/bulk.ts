import { http } from "./http";

export type BulkResult = { ok: boolean; updated: number };

export async function bulkArchive(token: string, noteIds: number[]): Promise<BulkResult> {
  return http<BulkResult>("/api/notes/bulk", {
    method: "POST",
    body: JSON.stringify({ action: "archive", note_ids: noteIds })
  }, token);
}

export async function bulkAddTag(token: string, noteIds: number[], tagName: string): Promise<BulkResult> {
  return http<BulkResult>("/api/notes/bulk", {
    method: "POST",
    body: JSON.stringify({ action: "add_tag", note_ids: noteIds, tag_name: tagName })
  }, token);
}
