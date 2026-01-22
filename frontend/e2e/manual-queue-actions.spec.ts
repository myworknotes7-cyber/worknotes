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

test("Select all / clear selection", async ({ page, request }) => {
  const tokenJson = await fetchToken(request, "manual-actions");
  const token = tokenJson.access_token as string;

  await page.addInitScript(({ token }) => {
    localStorage.setItem("worknotes_token", token);
  }, { token });

  await devSeed(request, token, { reset: true, label: "manual-actions" });

  await page.goto("/#/process");
  await expect(page.getByTestId("manual-queue")).toBeVisible({ timeout: 15000 });

  const items = page.locator('[data-testid^="manual-item-"]');
  const count = await items.count();
  test.skip(count < 1, "Need at least 1 item");

  await page.getByTestId("manual-actions-select-all").click();

  const firstId = (await items.first().getAttribute("data-testid"))!.replace("manual-item-", "");
  await expect(page.getByTestId(`manual-item-checkbox-${firstId}`)).toBeChecked();

  await page.getByTestId("selection-clear").click();
  await expect(page.getByTestId(`manual-item-checkbox-${firstId}`)).not.toBeChecked();
});

test("Resolve modal cancel does not trap UI", async ({ page, request }) => {
  const tokenJson = await fetchToken(request, "manual-actions-cancel");
  const token = tokenJson.access_token as string;

  await page.addInitScript(({ token }) => {
    localStorage.setItem("worknotes_token", token);
  }, { token });

  await devSeed(request, token, { reset: true, label: "manual-actions-cancel" });

  await page.goto("/#/process");
  await expect(page.getByTestId("manual-queue")).toBeVisible({ timeout: 15000 });

  const firstItem = page.locator('[data-testid^="manual-item-"]').first();
  const id = (await firstItem.getAttribute("data-testid"))!.replace("manual-item-", "");

  await page.getByTestId(`manual-item-checkbox-${id}`).check();
  await page.getByTestId("selection-resolve").click();
  await expect(page.getByTestId("resolve-modal")).toBeVisible();

  await page.getByTestId("resolve-cancel-button").click();
  await expect(page.getByTestId("resolve-modal")).toBeHidden();

  await page.getByTestId(`manual-item-checkbox-${id}`).check();
  await expect(page.getByTestId(`manual-item-checkbox-${id}`)).toBeChecked();
});

test("Resolve prefill uses primary domain", async ({ page, request }) => {
  const tokenJson = await fetchToken(request, "manual-resolve-prefill");
  const token = tokenJson.access_token as string;

  await page.addInitScript(({ token }) => {
    localStorage.setItem("worknotes_token", token);
  }, { token });

  await devSeed(request, token, { reset: true, label: "manual-resolve-prefill" });

  const previewResp = await request.post(backendUrl("/api/inbox/auto_sort/preview"), {
    headers: { Authorization: `Bearer ${token}` },
    data: { include_tagged: false },
  });
  expect(previewResp.ok()).toBeTruthy();
  const previewBody = await previewResp.json();
  const candidate = (previewBody.items || []).find((item) => {
    const noRule = item.matched_rule?.rule_id == null && item.selected_rule_id == null;
    const needsManual = noRule || item.conflict_reason != null || item.needs_review === true;
    return item.primary_domain && item.note_id && needsManual && !item.ignored;
  });
  test.skip(!candidate, "Need manual item with primary_domain");

  const domainsResp = await request.get(backendUrl("/api/domains"), {
    headers: { Authorization: `Bearer ${token}` },
  });
  expect(domainsResp.ok()).toBeTruthy();
  const domains = await domainsResp.json();
  test.skip(!domains.includes(candidate.primary_domain), "Need domain present in list");

  await page.goto("/#/process");
  await expect(page.getByTestId("manual-queue")).toBeVisible({ timeout: 15000 });
  await expect(page.getByTestId(`manual-item-${candidate.note_id}`)).toBeVisible({ timeout: 15000 });

  await page.getByTestId(`manual-resolve-${candidate.note_id}`).click();
  await expect(page.getByTestId("resolve-modal")).toBeVisible();
  await expect(page.getByTestId("resolve-domain-select")).toHaveValue(candidate.primary_domain);
});

test("Bulk ignore uses single request", async ({ page, request }) => {
  const tokenJson = await fetchToken(request, "manual-bulk-ignore");
  const token = tokenJson.access_token as string;

  await page.addInitScript(({ token }) => {
    localStorage.setItem("worknotes_token", token);
  }, { token });

  await devSeed(request, token, { reset: true, label: "manual-bulk-ignore" });

  let bulkCount = 0;
  let singleCount = 0;
  page.on("request", (req) => {
    const url = req.url();
    if (url.includes("/api/inbox/auto_sort/ignore_bulk")) bulkCount += 1;
    if (url.includes("/api/inbox/auto_sort/ignore") && !url.includes("ignore_bulk")) singleCount += 1;
  });

  await page.goto("/#/process");
  await expect(page.getByTestId("manual-queue")).toBeVisible({ timeout: 15000 });

  const items = page.locator('[data-testid^="manual-item-"]');
  const count = await items.count();
  test.skip(count < 2, "Need at least 2 items");

  const firstId = (await items.nth(0).getAttribute("data-testid"))!.replace("manual-item-", "");
  const secondId = (await items.nth(1).getAttribute("data-testid"))!.replace("manual-item-", "");

  await page.getByTestId(`manual-item-checkbox-${firstId}`).check();
  await page.getByTestId(`manual-item-checkbox-${secondId}`).check();
  await expect(page.getByTestId("selection-toolbar")).toBeVisible();

  const ignoreResp = page.waitForResponse((resp) => resp.url().includes("/api/inbox/auto_sort/ignore_bulk"));
  await page.getByTestId("selection-ignore").click();
  await expect(await ignoreResp).toBeTruthy();

  expect(bulkCount).toBe(1);
  expect(singleCount).toBe(0);

  await expect(page.getByTestId(`manual-item-${firstId}`)).toBeHidden();
  await expect(page.getByTestId(`manual-item-${secondId}`)).toBeHidden();
});
