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

test("Resolve single -> Unsorted -> item removed", async ({ page, request }) => {
  const tokenJson = await fetchToken(request, "unsorted-single");
  const token = tokenJson.access_token as string;

  await page.addInitScript(({ token }) => {
    localStorage.setItem("worknotes_token", token);
  }, { token });

  await devSeed(request, token, { dataset: "LARGE", reset: true, label: "unsorted-single" });

  await page.goto("/#/process");
  await expect(page.getByTestId("manual-queue")).toBeVisible();

  const firstItem = page.locator('[data-testid^="manual-item-"]').first();
  await expect(firstItem).toBeVisible();

  const idAttr = await firstItem.getAttribute("data-testid");
  const itemId = idAttr?.replace("manual-item-", "") || "unknown";

  await page.getByTestId(`manual-item-checkbox-${itemId}`).check();
  await page.getByTestId("action-focus").click();
  await expect(page.getByTestId("manual-focus")).toBeVisible();
  await page.getByTestId("manual-focus-resolve").click();

  await expect(page.getByTestId("resolve-modal")).toBeVisible();

  const applyToggle = page.getByTestId("resolve-apply-system-tags");
  await expect(applyToggle).toBeVisible();
  await expect(applyToggle).toBeChecked();
  await applyToggle.setChecked(false);
  await expect(applyToggle).not.toBeChecked();

  const domainSelect = page.getByTestId("resolve-domain-select");
  await expect(domainSelect).toBeEnabled();
  await domainSelect.selectOption({ value: "unsorted" }).catch(async () => {
    await domainSelect.selectOption({ label: /Без\s*сортировки|Unsorted/i });
  });

  const applyBtn = page.getByTestId("resolve-apply-button");
  await expect(applyBtn).toBeEnabled();
  const [applyRequest] = await Promise.all([
    page.waitForRequest((req) => req.url().includes("/api/inbox/auto_sort/resolve_apply")),
    applyBtn.click(),
  ]);
  const payload = applyRequest.postDataJSON() as { apply_system_tags?: boolean };
  expect(payload?.apply_system_tags).toBe(false);

  await expect(page.getByTestId("resolve-modal")).toBeHidden({ timeout: 20_000 });
  await expect(page.getByTestId(`manual-item-${itemId}`)).toHaveCount(0);
});

test("Bulk resolve -> Unsorted removes all selected", async ({ page, request }) => {
  const tokenJson = await fetchToken(request, "unsorted-bulk");
  const token = tokenJson.access_token as string;

  await page.addInitScript(({ token }) => {
    localStorage.setItem("worknotes_token", token);
  }, { token });

  await devSeed(request, token, { dataset: "LARGE", reset: true, label: "unsorted-bulk" });

  await page.goto("/#/process");
  await expect(page.getByTestId("manual-queue")).toBeVisible();

  const items = page.locator('[data-testid^="manual-item-"]:not([data-testid^="manual-item-checkbox-"])');
  await expect.poll(() => items.count(), { timeout: 10_000 }).toBeGreaterThan(1);
  const count = await items.count();
  expect(count, "Need at least 2 items for bulk").toBeGreaterThanOrEqual(2);

  const id1 = (await items.nth(0).getAttribute("data-testid"))!.replace("manual-item-", "");
  const id2 = (await items.nth(1).getAttribute("data-testid"))!.replace("manual-item-", "");

  await page.getByTestId(`manual-item-checkbox-${id1}`).check();
  await page.getByTestId(`manual-item-checkbox-${id2}`).check();

  await page.getByTestId(`manual-item-${id1}`).click();
  await expect(page.getByTestId("manual-focus")).toBeVisible();
  await page.getByTestId("manual-focus-bulk-resolve").click();
  await expect(page.getByTestId("resolve-modal")).toBeVisible();

  const ruleSelect = page.getByTestId("resolve-rule-select");
  await expect(ruleSelect).toBeDisabled();

  const domainSelect = page.getByTestId("resolve-domain-select");
  await expect(domainSelect).toBeEnabled();
  await domainSelect.selectOption({ value: "unsorted" }).catch(async () => {
    await domainSelect.selectOption({ label: /Без\s*сортировки|Unsorted/i });
  });

  const applyBtn = page.getByTestId("resolve-apply-button");
  await expect(applyBtn).toBeEnabled();
  await applyBtn.click();

  await expect(page.getByTestId("resolve-modal")).toBeHidden({ timeout: 20_000 });
  await expect(page.getByTestId(`manual-item-${id1}`)).toHaveCount(0);
  await expect(page.getByTestId(`manual-item-${id2}`)).toHaveCount(0);
});

test("Resolve domain list hides conflict-*", async ({ page, request }) => {
  const tokenJson = await fetchToken(request, "unsorted-conflict");
  const token = tokenJson.access_token as string;

  await page.addInitScript(({ token }) => {
    localStorage.setItem("worknotes_token", token);
  }, { token });

  await devSeed(request, token, { dataset: "LARGE", reset: true, label: "unsorted-conflict" });

  await page.goto("/#/process");
  await expect(page.getByTestId("manual-queue")).toBeVisible();

  const firstItem = page.locator('[data-testid^="manual-item-"]').first();
  const id = (await firstItem.getAttribute("data-testid"))!.replace("manual-item-", "");

  await page.getByTestId(`manual-item-checkbox-${id}`).check();
  await page.getByTestId("action-focus").click();
  await expect(page.getByTestId("manual-focus")).toBeVisible();
  await page.getByTestId("manual-focus-resolve").click();
  await expect(page.getByTestId("resolve-modal")).toBeVisible();

  const domainSelect = page.getByTestId("resolve-domain-select");
  const optionsText = await domainSelect.locator("option").allTextContents();
  expect(optionsText.join(" ")).not.toMatch(/conflict-/i);

  await page.getByTestId("resolve-cancel-button").click();
  await expect(page.getByTestId("resolve-modal")).toBeHidden();
});
