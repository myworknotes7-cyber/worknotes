import { expect, test } from "@playwright/test";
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
  const resp = await request.post(`/api/dev/token?tg_user_id=${uniqueTgUserId()}`);
  const body = await resp.text();
  console.log(`[${label}] dev/token status=${resp.status()} body=${body}`);
  expect(resp.ok()).toBeTruthy();
  return JSON.parse(body) as { access_token: string };
}

test("AutoSort: no-rule item shows Resolve and can be resolved", async ({ page, request }) => {
  const tokenJson = await fetchToken(request, "resolve-no-rule");
  const token = tokenJson.access_token as string;
  const headers = { Authorization: `Bearer ${token}` };

  await page.addInitScript(({ token }) => {
    localStorage.setItem("worknotes_token", token);
  }, { token });

  await devSeed(request, token, { reset: true, label: "resolve-no-rule" });

  const previewResp = await request.post("/api/inbox/auto_sort/preview", { headers });
  expect(previewResp.ok()).toBeTruthy();
  const previewJson = await previewResp.json();
  const previewItems = (previewJson.items ?? []) as Array<{
    note_id?: number | null;
    primary_domain?: string | null;
    candidates_domains?: string[];
    matched_rule?: { rule_id?: number | null } | null;
    selected_rule_id?: string | number | null;
  }>;
  const target = previewItems.find((item) => {
    const noRule = item.matched_rule?.rule_id == null && item.selected_rule_id == null;
    const hasDomain = Boolean(item.primary_domain) || Boolean(item.candidates_domains?.length);
    return noRule && hasDomain && item.note_id;
  });
  expect(target).toBeTruthy();
  const targetNoteId = Number(target?.note_id ?? 0);
  const targetDomain = (target?.primary_domain || target?.candidates_domains?.[0] || "").trim();
  expect(targetNoteId).toBeTruthy();
  expect(targetDomain).toBeTruthy();

  await page.goto("/#/auto-sort");

  const noRuleGroup = page.getByTestId("autosort-group-no_rule");
  await expect(noRuleGroup).toBeVisible();

  const card = page.getByTestId(`autosort-item-${targetNoteId}`);
  await expect(card).toBeVisible();
  await page.getByTestId(`resolve-${targetNoteId}`).click();
  await expect(page.getByTestId("resolve-apply")).toBeVisible();

  await page.getByTestId("resolve-domain").selectOption(targetDomain);

  const previewWait = page.waitForResponse(
    (resp) => resp.url().includes("/api/inbox/auto_sort/preview") && resp.status() === 200
  );
  await page.getByTestId("resolve-apply").click();
  await previewWait;

  await expect(card).toHaveCount(0);
});
