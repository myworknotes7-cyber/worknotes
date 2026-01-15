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

test("manual ignore updates list", async ({ page, request }) => {
  const tokenJson = await fetchToken(request, "manual-ignore");
  const token = tokenJson.access_token as string;
  const headers = { Authorization: `Bearer ${token}` };

  await page.addInitScript(({ token }) => {
    localStorage.setItem("worknotes_token", token);
  }, { token });

  await devSeed(request, token, { reset: true, label: "manual-ignore" });

  const previewResp = await request.post(backendUrl("/api/inbox/auto_sort/preview"), { headers });
  expect(previewResp.ok()).toBeTruthy();
  const previewJson = await previewResp.json();
  const previewItems = (previewJson.items ?? []) as Array<{
    note_id?: number | null;
    matched_rule?: { rule_id?: number | null } | null;
    selected_rule_id?: string | number | null;
  }>;
  const target = previewItems.find((item) => item.matched_rule?.rule_id == null && item.selected_rule_id == null && item.note_id);
  expect(target).toBeTruthy();
  const noteId = String(target?.note_id ?? "");

  await page.goto("/#/inbox/manual");

  const noRuleGroup = page.getByTestId("manual-group-no_rule");
  await expect(noRuleGroup).toBeVisible();
  await expect(page.getByTestId(`manual-item-${noteId}`)).toBeVisible();

  await page.getByTestId(`manual-ignore-${noteId}`).click();

  await expect(page.getByTestId(`manual-item-${noteId}`)).toHaveCount(0);
});
