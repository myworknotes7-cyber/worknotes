import { expect, test } from "@playwright/test";
import { backendUrl } from "./helpers/backend-url";
import { devSeedE2E } from "./helpers/dev-seed";

test.describe.skip("@skeleton process overlay click contract", () => {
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

  test("confirm sheet blocks or allows background clicks (define contract)", async ({ page, request }) => {
    const tokenJson = await fetchToken(request, "overlay-contract");
    const token = tokenJson.access_token as string;

    await page.addInitScript(({ token }) => {
      localStorage.setItem("worknotes_token", token);
    }, { token });

    const seed = await devSeedE2E(request, token, "overlay-contract");
    expect(seed.manual_queue.ids.length).toBeGreaterThanOrEqual(1);

    await page.goto("/#/process");
    await expect(page.getByTestId("manual-queue")).toBeVisible({ timeout: 15000 });

    const [firstId] = seed.manual_queue.ids;
    await page.getByTestId(`manual-item-checkbox-${firstId}`).check();
    await page.getByTestId("selection-ignore").click();

    await expect(page.getByTestId("manual-confirm-ignore")).toBeVisible();

    // TODO: decide expected behavior:
    // - if confirm sheet is modal, clicking background should NOT toggle selection.
    // - if non-blocking, clicking background should toggle selection.
    // Replace the expectation below based on product contract.
    await page.getByTestId(`manual-item-checkbox-${firstId}`).click();
    // TODO: assert checkbox state based on contract.

    await page.getByTestId("manual-confirm-ignore-cancel").click();
    await expect(page.getByTestId("manual-confirm-ignore")).toBeHidden();

    // After closing, background clicks should work.
    await page.getByTestId(`manual-item-checkbox-${firstId}`).click();
    await expect(page.getByTestId(`manual-item-checkbox-${firstId}`)).toBeChecked();
  });
});
