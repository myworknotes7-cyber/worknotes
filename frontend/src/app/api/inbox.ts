import { http } from "./http";
import { refreshSummary } from "./boxes";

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
  content_status?: "processing" | "ready" | null;
};
export type InboxNextResponse = { note: Note | null; remaining_count: number };
export type AutoSortStats = { total: number; video: number; audio: number; photo: number; document: number; linkfile: number };
export type AutoSortQuickApplyResponse = AutoSortStats & {
  run_id?: string | null;
  applied_count: number;
  skipped_count: number;
};
export type AutoSortPreviewBody = {
  include_tagged?: boolean;
  include_ignored?: boolean;
  limit?: number;
  offset?: number;
};
export type AutoSortPreviewResponse = {
  plan_id: string;
  created_at: string;
  items: Array<{
    note_id?: number | null;
    detected_urls?: string[] | null;
    primary_domain?: string | null;
    candidates_domains?: string[];
    candidate_rules?: Array<{
      rule_id?: string | null;
      title?: string | null;
      match_domain?: string | null;
      tags?: string[];
      mode?: "auto" | "suggest" | "manual" | null;
    }>;
    selected_rule_id?: string | number | null;
    matched_rule?: {
      rule_id?: number | null;
      name?: string | null;
      domain?: string | null;
      mode?: "auto" | "suggest" | "manual" | null;
    } | null;
    tags_to_add?: string[];
    confidence?: number;
    conflict_reason?: "MULTI_DOMAIN" | "MULTI_RULE" | "CONFLICT_TAGS" | null;
    explanations?: string[];
    needs_review?: boolean;
    reason?: string;
    ignored?: boolean;
  }>;
  summary: {
    ready: number;
    needs_review: number;
    no_changes: number;
    by_rule?: Record<string, number>;
  };
};
export type AutoSortApplyBody = {
  plan_id: string;
  note_ids?: number[];
  apply_needs_review?: boolean;
};
export type AutoSortApplyResponse = {
  run_id?: string;
  applied_count?: number;
  skipped_count?: number;
  by_rule?: Record<string, number>;
  by_tag?: Record<string, number>;
};
export type AutoSortResolveApplyBody = {
  note_id: number;
  chosen_domain: string;
  chosen_rule_id?: string | null;
  apply_system_tags?: boolean;
  remember_primary_domain?: boolean;
};
export type AutoSortResolveApplyResponse = {
  run_id?: string;
  applied?: boolean;
  added_tags?: string[];
  already_present?: string[];
  note_id?: number;
};
export type AutoSortIgnoreBody = {
  note_id: number;
  ignored: boolean;
};
export type AutoSortIgnoreResponse = {
  ok?: boolean;
};
export type AutoSortIgnoreBulkBody = {
  note_ids: number[];
  ignored: boolean;
};

export async function inboxNext(token: string, excludeIds: number[]) {
  const qs = excludeIds.length ? `?exclude=${excludeIds.join(",")}` : "";
  return http<InboxNextResponse>(`/api/inbox/next${qs}`, {}, token);
}

export async function inboxAutoSort(token: string) {
  const res = await http<AutoSortQuickApplyResponse>(`/api/inbox/auto_sort`, { method: "POST" }, token);
  await refreshSummary(token);
  return res;
}

export async function previewAutoSort(token: string, body: AutoSortPreviewBody) {
  const { include_ignored, ...payload } = body;
  const qs = include_ignored ? "?include_ignored=true" : "";
  return http<AutoSortPreviewResponse>(
    `/api/inbox/auto_sort/preview${qs}`,
    { method: "POST", body: JSON.stringify(payload) },
    token
  );
}

export async function applyAutoSort(token: string, body: AutoSortApplyBody) {
  const res = await http<AutoSortApplyResponse>(
    `/api/inbox/auto_sort/apply`,
    { method: "POST", body: JSON.stringify(body) },
    token
  );
  await refreshSummary(token);
  return res;
}

export async function resolveAutoSortApply(token: string, body: AutoSortResolveApplyBody) {
  const res = await http<AutoSortResolveApplyResponse>(
    `/api/inbox/auto_sort/resolve_apply`,
    { method: "POST", body: JSON.stringify(body) },
    token
  );
  await refreshSummary(token);
  return res;
}

export async function undoAutoSort(token: string, runId: string) {
  const res = await http<{ undone_count?: number }>(
    `/api/inbox/auto_sort/undo`,
    { method: "POST", body: JSON.stringify({ run_id: runId }) },
    token
  );
  await refreshSummary(token);
  return res;
}

export async function ignoreAutoSort(token: string, body: AutoSortIgnoreBody) {
  const res = await http<AutoSortIgnoreResponse>(
    `/api/inbox/auto_sort/ignore`,
    { method: "POST", body: JSON.stringify(body) },
    token
  );
  await refreshSummary(token);
  return res;
}

export async function ignoreAutoSortBulk(token: string, body: AutoSortIgnoreBulkBody) {
  const res = await http<AutoSortIgnoreResponse>(
    `/api/inbox/auto_sort/ignore_bulk`,
    { method: "POST", body: JSON.stringify(body) },
    token
  );
  await refreshSummary(token);
  return res;
}
