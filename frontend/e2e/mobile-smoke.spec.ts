import { expect, test } from "@playwright/test";
import { backendUrl } from "./helpers/backend-url";
import { devSeedE2E } from "./helpers/dev-seed";

test.describe("@mobile @smoke", () => {
  test.beforeEach(async ({ page, request }) => {
    await page.route("https://telegram.org/js/telegram-web-app.js", (route) => {
      route.fulfill({
        status: 200,
        contentType: "application/javascript",
        body: "window.Telegram = window.Telegram || {}; window.Telegram.WebApp = window.Telegram.WebApp || {};",
      });
    });

    const tgUserId = Date.now() + Math.floor(Math.random() * 1000);
    const resp = await request.post(backendUrl(`/api/dev/token?tg_user_id=${tgUserId}`));
    const body = await resp.text();
    console.log(`[mobile] dev/token status=${resp.status()} body=${body}`);
    expect(resp.ok()).toBeTruthy();
    const token = (JSON.parse(body) as { access_token: string }).access_token;

    await page.addInitScript(({ token }) => {
      localStorage.setItem("worknotes_token", token);
    }, { token });

    await devSeedE2E(request, token, "mobile");
  });

  test("home tiles and box navigation", async ({ page }) => {
    await page.goto("/#/");
    await expect(page.getByTestId("tile-inbox")).toBeVisible();

    await page.goto("/#/box/photo");
    await expect(page).toHaveURL(/#\/box\/photo/);
    await expect(page.getByTestId("notes-results")).toBeAttached();
    await expect
      .poll(async () => {
        const hasCards = await page.getByTestId("notes-results").locator("div[data-testid]").count();
        const emptyVisible = await page.getByText("Ничего не найдено").isVisible();
        return hasCards > 0 || emptyVisible;
      })
      .toBeTruthy();

    await page.getByRole("button", { name: "Назад" }).click();
    await expect(page.getByTestId("tile-inbox")).toBeVisible();
  });

  test("process queue interactions", async ({ page }) => {
    await page.goto("/#/process");
    await expect(page.getByTestId("manual-queue")).toBeVisible({ timeout: 15000 });

    const firstItem = page.locator('[data-testid^="manual-item-"]').first();
    await expect(firstItem).toBeVisible();
    const id = (await firstItem.getAttribute("data-testid"))!.replace("manual-item-", "");

    await page.getByTestId(`manual-item-checkbox-${id}`).check();
    await expect(page.getByTestId(`manual-item-checkbox-${id}`)).toBeChecked();

    await page.getByTestId("action-focus").click();
    await expect(page.getByTestId("manual-focus")).toBeVisible();
    await page.getByTestId("manual-focus-resolve").click();
    await expect(page.getByTestId("resolve-modal")).toBeVisible();

    const domainSelect = page.getByTestId("resolve-domain-select");
    await expect(domainSelect).toBeEnabled();
    const domainOptions = await domainSelect.locator("option").evaluateAll((nodes) =>
      nodes.map((node) => node.getAttribute("value") || "").filter(Boolean)
    );
    expect(domainOptions.length).toBeGreaterThan(0);
    await domainSelect.selectOption(domainOptions[0]);

    const ruleSelect = page.getByTestId("resolve-rule-select");
    const ruleOptions = await ruleSelect.locator("option").evaluateAll((nodes) =>
      nodes.map((node) => node.getAttribute("value") || "").filter(Boolean)
    );
    if (ruleOptions.length) {
      await ruleSelect.selectOption(ruleOptions[0]);
    }

    await expect(page.getByTestId("resolve-apply-button")).toBeEnabled();
    await expect(page.getByTestId("resolve-cancel-button")).toBeEnabled();

    await page.getByTestId("resolve-apply-button").click();
    await expect(page.getByTestId("resolve-modal")).toBeHidden();
  });
});
