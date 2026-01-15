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

test("autosort one-click shows manual CTA and groups", async ({ page, request }) => {
  const tokenJson = await fetchToken(request, "autosort-cta");
  const token = tokenJson.access_token as string;

  await page.addInitScript(({ token }) => {
    localStorage.setItem("worknotes_token", token);
  }, { token });

  await devSeed(request, token, { reset: true, label: "autosort-cta" });

  await page.goto("/#/auto-sort");

  await expect(page.getByTestId("manual-search")).toHaveCount(0);
  await expect(page.getByTestId("manual-group-no_rule")).toHaveCount(0);

  const autoSortRespPromise = page.waitForResponse(
    (resp) => resp.url().includes("/api/inbox/auto_sort") && resp.request().method() === "POST"
  );
  await page.getByTestId("autosort-run").click();
  await autoSortRespPromise;

  await expect(page.getByTestId("toast")).toBeVisible();
  await expect(page.getByTestId("toast-undo")).toBeVisible();

  const manualCta = page.getByTestId("autosort-open-manual");
  await expect(manualCta).toBeVisible();
  await manualCta.click();

  const manualGroup = page.getByTestId("manual-group-no_rule").or(page.getByTestId("manual-group-needs_review"));
  await expect(manualGroup).toBeVisible();
});
