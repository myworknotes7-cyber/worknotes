import { expect, test } from "@playwright/test";
import { backendUrl } from "./helpers/backend-url";
import { devSeed } from "./helpers/dev-seed";

test.beforeEach(async ({ page }) => {
  await page.route("https://telegram.org/js/telegram-web-app.js", (route) => {
    route.fulfill({
      status: 200,
      contentType: "application/javascript",
      body: "window.Telegram = window.Telegram || {}; window.Telegram.WebApp = window.Telegram.WebApp || {};",
    });
  });

  await page.addInitScript(() => {
    const originalFetch = window.fetch.bind(window);
    (window as any).__fetchLog = [];
    window.fetch = async (...args) => {
      const [input, init] = args as [RequestInfo, RequestInit | undefined];
      const url = typeof input === "string" ? input : input.url;
      (window as any).__fetchLog.push({
        url,
        method: init?.method ?? "GET",
        body: init?.body ?? null,
      });
      return originalFetch(...args);
    };
  });
});

function uniqueTgUserId(): number {
  return Date.now() + Math.floor(Math.random() * 1000);
}

async function fetchToken(request, label: string) {
  const resp = await request.post(backendUrl(`/api/dev/token?tg_user_id=${uniqueTgUserId()}`));
  const body = await resp.text();
  console.log(`[${label}] dev/token status=${resp.status()} body=${body}`);
  expect(resp.ok()).toBeTruthy();
  return JSON.parse(body) as { access_token: string };
}

test("@smoke manual queue pagination sends offset or grows limit", async ({ page, request }) => {
  const tokenJson = await fetchToken(request, "manual-pagination");
  const token = tokenJson.access_token as string;

  await page.addInitScript(({ token }) => {
    localStorage.setItem("worknotes_token", token);
  }, { token });

  await devSeed(request, token, { dataset: "FULL", reset: true, label: "manual-pagination" });

  const previewCheck = await request.post(backendUrl("/api/inbox/auto_sort/preview"), {
    headers: { Authorization: `Bearer ${token}` },
    data: { limit: 80, offset: 0 },
  });
  expect(previewCheck.ok()).toBeTruthy();
  const previewJson = await previewCheck.json();
  if ((previewJson.items || []).length < 60) {
    test.skip(true, "not enough manual queue items for pagination");
  }

  await page.goto("/#/process");
  await expect(page.getByTestId("manual-queue")).toBeVisible({ timeout: 15000 });
  const loadMoreButton = page.getByTestId("manual-load-more");
  await expect(loadMoreButton).toBeVisible({ timeout: 15000 });
  await expect(loadMoreButton).toBeEnabled({ timeout: 15000 });

  const fetchCount = await page.evaluate(() => ((window as any).__fetchLog as any[])?.length ?? 0);
  await loadMoreButton.click();

  await page.waitForFunction((before) => {
    const entries = (window as any).__fetchLog as Array<{ url: string; method: string }>;
    if (!entries) return false;
    return (
      entries.length > (before as number) &&
      entries.some((entry) => entry.method === "POST" && entry.url.includes("/api/inbox/auto_sort/preview"))
    );
  }, fetchCount);

  const entry = await page.evaluate(() => {
    const entries = (window as any).__fetchLog as Array<{ url: string; method: string; body: string | null }>;
    const matching = entries.filter((item) => item.method === "POST" && item.url.includes("/api/inbox/auto_sort/preview"));
    return matching.length ? matching[matching.length - 1] : null;
  });
  expect(entry).toBeTruthy();
  let body: { limit?: number; offset?: number } = {};
  try {
    if (entry?.body) body = JSON.parse(entry.body as string) as { limit?: number; offset?: number };
  } catch {
    try {
      const raw = entry?.body ?? null;
      body = raw ? (JSON.parse(raw) as { limit?: number; offset?: number }) : {};
    } catch {
      body = {};
    }
  }
  expect(body.limit ?? 0).toBeGreaterThanOrEqual(60);
  const usesOffset = typeof body.offset === "number" && body.offset >= 60;
  const growsLimit = typeof body.offset === "number" && body.offset === 0 && (body.limit ?? 0) > 60;
  expect(usesOffset || growsLimit).toBeTruthy();
});
