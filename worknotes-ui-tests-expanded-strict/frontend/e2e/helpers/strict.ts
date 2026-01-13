import { expect, APIRequestContext, Page } from "@playwright/test";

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

export const TOKEN_KEY = "worknotes_token";

export async function stubTelegramWebApp(page: Page) {
  await page.route("https://telegram.org/js/telegram-web-app.js", (route) => {
    route.fulfill({
      status: 200,
      contentType: "application/javascript",
      body: "window.Telegram = window.Telegram || {}; window.Telegram.WebApp = window.Telegram.WebApp || {};",
    });
  });
}

export function uniqueTgUserId(): number {
  return Date.now() + Math.floor(Math.random() * 1000);
}

/**
 * Obtain a dev JWT (DEV_MODE=1) via backend endpoint, through the frontend baseURL/proxy.
 */
export async function devToken(request: APIRequestContext, label = "e2e"): Promise<string> {
  const uid = uniqueTgUserId();
  const resp = await request.post(`/api/dev/token?tg_user_id=${uid}`);
  expect(resp.ok()).toBeTruthy();
  const data = (await resp.json()) as any;
  const tok = data?.access_token as string;
  expect(typeof tok).toBe("string");
  // eslint-disable-next-line no-console
  console.log(`[devToken:${label}] tg_user_id=${uid}`);
  return tok;
}

export async function setAuthToken(page: Page, token: string) {
  await page.addInitScript(
    ([k, v]) => {
      localStorage.setItem(k, v);
    },
    [TOKEN_KEY, token]
  );
}

export async function seed(request: APIRequestContext, token: string, reset = true, dataset = "") {
  const qs = new URLSearchParams();
  if (reset) qs.set("reset", "1");
  if (dataset) qs.set("dataset", dataset);
  const resp = await request.post(`/api/dev/seed?${qs.toString()}`, {
    headers: { Authorization: `Bearer ${token}` },
  });
  expect(resp.ok()).toBeTruthy();
  const data = (await resp.json()) as any;
  // eslint-disable-next-line no-console
  console.log(`[seed]`, data);
  return data;
}

export async function apiSummary(request: APIRequestContext, token: string): Promise<BoxesSummary> {
  const resp = await request.get("/api/boxes/summary", {
    headers: { Authorization: `Bearer ${token}` },
  });
  expect(resp.ok()).toBeTruthy();
  return (await resp.json()) as BoxesSummary;
}

export async function apiNotesList(
  request: APIRequestContext,
  token: string,
  params: Record<string, string | number | boolean | undefined | null>
) {
  const qs = new URLSearchParams();
  for (const [k, v] of Object.entries(params)) {
    if (v === undefined || v === null) continue;
    qs.set(k, String(v));
  }
  const resp = await request.get(`/api/notes?${qs.toString()}`, {
    headers: { Authorization: `Bearer ${token}` },
  });
  expect(resp.ok()).toBeTruthy();
  return (await resp.json()) as any;
}

export async function apiFindNoteById(request: APIRequestContext, token: string, id: number) {
  // Seed datasets are small; request a large page_size and search.
  const data = await apiNotesList(request, token, { status: "all", page: 1, page_size: 500 });
  const items = (data.items ?? []) as any[];
  const found = items.find((n) => n?.id === id);
  expect(found, `note id=${id} must exist in /api/notes?status=all`).toBeTruthy();
  return found;
}

export async function apiInboxNext(request: APIRequestContext, token: string) {
  const resp = await request.get("/api/inbox/next", {
    headers: { Authorization: `Bearer ${token}` },
  });
  expect(resp.ok()).toBeTruthy();
  return (await resp.json()) as any;
}

export async function readTileCount(page: Page, testId: string): Promise<number> {
  const tile = page.getByTestId(testId);
  await expect(tile).toBeVisible();
  const txt = (await tile.locator(".tileCount").innerText()).trim();
  const n = Number.parseInt(txt, 10);
  expect(Number.isFinite(n)).toBeTruthy();
  return n;
}

export async function readInlineCountFromParen(page: Page, testId: string): Promise<number> {
  const el = page.getByTestId(testId);
  await expect(el).toBeVisible();
  const txt = (await el.innerText()).trim();
  const m = txt.match(/\((\d+)\)/);
  expect(m, `count not found in: ${txt}`).toBeTruthy();
  return Number.parseInt(m![1], 10);
}

export async function uiHomeCounters(page: Page): Promise<BoxesSummary> {
  return {
    inbox: await readTileCount(page, "tile-inbox"),
    video: await readTileCount(page, "tile-video"),
    audio: await readTileCount(page, "tile-audio"),
    photo: await readTileCount(page, "tile-photo"),
    doc: await readTileCount(page, "tile-doc"),
    linkfile: await readTileCount(page, "tile-linkfile"),
    archived: await readInlineCountFromParen(page, "tile-archived"),
    deleted: await readInlineCountFromParen(page, "tile-deleted"),
  };
}

export async function expectHomeMatchesApi(page: Page, request: APIRequestContext, token: string) {
  const ui = await uiHomeCounters(page);
  const api = await apiSummary(request, token);
  expect(ui).toEqual(api);
}

export function expectDelta(before: BoxesSummary, after: BoxesSummary, delta: Partial<Record<keyof BoxesSummary, number>>) {
  for (const [k, d] of Object.entries(delta)) {
    const key = k as keyof BoxesSummary;
    expect(after[key] - before[key]).toBe(d);
  }
}

export async function gotoHome(page: Page) {
  await page.goto("/#/");
  await expect(page.getByTestId("tile-inbox")).toBeVisible();
}
