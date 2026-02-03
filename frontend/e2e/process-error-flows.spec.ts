import { expect, test } from "@playwright/test";
import { backendUrl } from "./helpers/backend-url";
import { devSeedE2E } from "./helpers/dev-seed";

test.describe.skip("@skeleton process error flows", () => {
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

  test("bulk action failure shows error UX and keeps context", async ({ page, request }) => {
    const tokenJson = await fetchToken(request, "process-error-bulk");
    const token = tokenJson.access_token as string;

    await page.addInitScript(({ token }) => {
      localStorage.setItem("worknotes_token", token);
    }, { token });

    const seed = await devSeedE2E(request, token, "process-error-bulk");
    expect(seed.manual_queue.ids.length).toBeGreaterThanOrEqual(1);

    await page.goto("/#/process");
    await expect(page.getByTestId("manual-queue")).toBeVisible({ timeout: 15000 });

    const [firstId] = seed.manual_queue.ids;
    await page.getByTestId(`manual-item-checkbox-${firstId}`).check();

    // TODO: decide which endpoint to fail based on action contract.
    // Example: /api/notes/bulk (archive/delete) or /api/inbox/auto_sort/resolve_apply.
    await page.route("**/api/notes/bulk", (route) => {
      route.fulfill({ status: 500, contentType: "application/json", body: JSON.stringify({ detail: "TEST_FAIL" }) });
    });

    await page.getByTestId("selection-archive").click();
    await expect(page.getByTestId("manual-confirm-archive")).toBeVisible();
    await page.getByTestId("manual-confirm-archive-confirm").click();

    // TODO: assert UX contract:
    // - toast with error
    // - sheet stays open or closes
    // - selection state preserved or cleared
  });
});
