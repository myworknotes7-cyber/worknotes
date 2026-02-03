import { expect, test } from "@playwright/test";
import { backendUrl } from "./helpers/backend-url";
import { devSeedE2E } from "./helpers/dev-seed";

test.describe.skip("@skeleton process selection sync", () => {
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

  test("selection remains valid after refresh while modal open", async ({ page, request }) => {
    const tokenJson = await fetchToken(request, "process-selection-sync");
    const token = tokenJson.access_token as string;

    await page.addInitScript(({ token }) => {
      localStorage.setItem("worknotes_token", token);
    }, { token });

    const seed = await devSeedE2E(request, token, "process-selection-sync");
    expect(seed.manual_queue.ids.length).toBeGreaterThanOrEqual(2);

    await page.goto("/#/process");
    await expect(page.getByTestId("manual-queue")).toBeVisible({ timeout: 15000 });

    const [firstId, secondId] = seed.manual_queue.ids;
    await page.getByTestId(`manual-item-checkbox-${firstId}`).check();
    await page.getByTestId(`manual-item-checkbox-${secondId}`).check();

    await page.getByTestId("action-focus").click();
    await expect(page.getByTestId("manual-focus")).toBeVisible();

    // TODO: trigger a list refresh while focus or resolve is open.
    // Options: change filters, search query, or trigger a manual reload.

    // TODO: assert selection state is consistent with refreshed items.
    // Expected contract: selection drops missing ids but keeps existing ones.

    await page.getByTestId("manual-focus-close").click();
    await expect(page.getByTestId("manual-focus")).toBeHidden();
  });
});
