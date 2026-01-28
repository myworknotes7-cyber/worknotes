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
  await expect(page.getByTestId("manual-load-more")).toBeVisible({ timeout: 15000 });

  const waitPreviewRequest = page.waitForRequest((req) => {
    if (!req.url().includes("/api/inbox/auto_sort/preview")) return false;
    if (req.method() !== "POST") return false;
    const payload = req.postDataJSON() as { limit?: number; offset?: number } | null;
    if (!payload) return false;
    return typeof payload.limit === "number";
  });

  await page.getByTestId("manual-load-more").click();
  const req = await waitPreviewRequest;
  const body = req.postDataJSON() as { limit?: number; offset?: number };
  expect(body.limit ?? 0).toBeGreaterThanOrEqual(60);
  const usesOffset = typeof body.offset === "number" && body.offset >= 60;
  const growsLimit = typeof body.offset === "number" && body.offset === 0 && (body.limit ?? 0) > 60;
  expect(usesOffset || growsLimit).toBeTruthy();
});
