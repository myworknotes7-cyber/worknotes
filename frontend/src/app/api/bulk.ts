import { http } from "./http";
import { refreshSummary } from "./boxes";

export type BulkResult = { ok: boolean; updated: number };

export async function bulkArchive(token: string, noteIds: number[]): Promise<BulkResult> {
  const res = await http<BulkResult>("/api/notes/bulk", {
    method: "POST",
    body: JSON.stringify({ action: "archive", note_ids: noteIds })
  }, token);
  await refreshSummary(token);
  return res;
}

export async function bulkAddTag(token: string, noteIds: number[], tagName: string): Promise<BulkResult> {
  const res = await http<BulkResult>("/api/notes/bulk", {
    method: "POST",
    body: JSON.stringify({ action: "add_tag", note_ids: noteIds, tag_name: tagName })
  }, token);
  await refreshSummary(token);
  return res;
}
