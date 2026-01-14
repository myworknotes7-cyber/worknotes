import { http } from "./http";
import { Note } from "./inbox";

export type BoxesSummary = {
  inbox: number;
  video: number;
  audio: number;
  photo: number;
  doc: number;
  linkfile: number;
  archived: number;
  deleted: number;
};

export type NotesPage = {
  items: Note[];
  total: number;
  offset: number;
  limit: number;
};

const SUMMARY_CACHE_TTL_MS = 60_000;
let summaryCache: { value?: BoxesSummary; ts: number; token?: string; inflight?: Promise<BoxesSummary> } = {
  ts: 0,
};

export function invalidateSummaryCache() {
  summaryCache = { ts: 0 };
}

export async function refreshSummary(token: string) {
  invalidateSummaryCache();
  return getSummary(token);
}

export async function getSummary(token: string) {
  const now = Date.now();
  if (summaryCache.token !== token) {
    summaryCache = { ts: 0, token };
  }
  if (summaryCache.value && now - summaryCache.ts < SUMMARY_CACHE_TTL_MS) {
    return summaryCache.value;
  }
  if (summaryCache.inflight) return summaryCache.inflight;

  summaryCache.token = token;
  summaryCache.inflight = http<BoxesSummary>(`/api/boxes/summary`, {}, token)
    .then((res) => {
      summaryCache.value = res;
      summaryCache.ts = Date.now();
      summaryCache.token = token;
      return res;
    })
    .finally(() => {
      summaryCache.inflight = undefined;
    });
  return summaryCache.inflight;
}

export async function listBox(token: string, boxId: string, limit: number, offset: number) {
  return http<NotesPage>(`/api/boxes/${boxId}?limit=${limit}&offset=${offset}`, {}, token);
}
