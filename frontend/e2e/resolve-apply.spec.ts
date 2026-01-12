import { expect, test } from "@playwright/test";

type PreviewItem = {
  note_id?: number | null;
  id?: number | null;
  needs_review?: boolean;
  primary_domain?: string | null;
  candidates_domains?: string[];
  candidate_rules?: Array<{
    rule_id?: string | number | null;
    match_domain?: string | null;
    tags?: string[];
  }>;
  matched_rule?: {
    rule_id?: string | number | null;
    domain?: string | null;
  } | null;
};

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
  return JSON.parse(body) as { access_token: string; user?: { id?: number } };
}

async function authAndSeed(page, request) {
  const tokenJson = await fetchToken(request, "resolve");
  console.log(`[resolve] dev/token user_id=${tokenJson?.user?.id}`);
  const token = tokenJson.access_token as string;

  await page.addInitScript(({ token }) => {
    localStorage.setItem("worknotes_token", token);
  }, { token });

  const seedResp = await request.post("/api/dev/seed?dataset=NR-001&reset=1", {
    headers: { Authorization: `Bearer ${token}` },
  });
  console.log(`[resolve] dev/seed status=${seedResp.status()}`);
  expect(seedResp.ok()).toBeTruthy();

  return token;
}

function pickNeedsReviewItem(items: PreviewItem[]): PreviewItem {
  const needs = items.filter((item) => item.needs_review);
  expect(needs.length).toBeGreaterThan(0);
  return needs[0];
}

function resolveChoice(item: PreviewItem) {
  const noteId = item.note_id ?? item.id ?? null;
  const candidate = item.candidate_rules?.[0] ?? null;
  const chosenRuleId = candidate?.rule_id ?? item.matched_rule?.rule_id ?? null;
  const chosenDomain =
    candidate?.match_domain ??
    item.primary_domain ??
    item.candidates_domains?.[0] ??
    null;

  expect(noteId).toBeTruthy();
  expect(chosenDomain).toBeTruthy();
  expect(chosenRuleId).toBeTruthy();

  return {
    noteId: Number(noteId),
    chosenDomain: String(chosenDomain),
    chosenRuleId: String(chosenRuleId),
  };
}

test("resolve_apply updates preview and undo restores tags", async ({ page, request }) => {
  const token = await authAndSeed(page, request);
  const headers = { Authorization: `Bearer ${token}` };

  const previewResp = await request.post("/api/inbox/auto_sort/preview", { headers });
  console.log(`[resolve] preview status=${previewResp.status()}`);
  expect(previewResp.ok()).toBeTruthy();
  const previewJson = await previewResp.json();
  console.log(`[resolve] preview items=${(previewJson.items ?? []).length}`);
  const items = (previewJson.items ?? []) as PreviewItem[];
  const item = pickNeedsReviewItem(items);
  const { noteId, chosenDomain, chosenRuleId } = resolveChoice(item);
  console.log(`[resolve] pick note_id=${noteId} domain=${chosenDomain} rule_id=${chosenRuleId}`);

  await page.goto("/#/auto-sort");
  const card = page.locator("label", { hasText: `#${noteId}` });
  await expect(card).toBeVisible();

  const resolveResp = await request.post("/api/inbox/auto_sort/resolve_apply", {
    headers,
    data: {
      note_id: noteId,
      chosen_domain: chosenDomain,
      chosen_rule_id: chosenRuleId,
      apply_system_tags: true,
    },
  });
  const resolveStatus = resolveResp.status();
  const resolveBody = await resolveResp.text();
  console.log(`[resolve] resolve_apply status=${resolveStatus} body=${resolveBody}`);
  expect(resolveResp.ok()).toBeTruthy();
  const resolveJson = JSON.parse(resolveBody);
  const addedTags = (resolveJson.added_tags ?? []) as string[];
  expect(resolveJson.run_id).toBeTruthy();
  expect(addedTags.length).toBeGreaterThan(0);

  const previewWait1 = page.waitForResponse(
    (resp) => resp.url().includes("/api/inbox/auto_sort/preview") && resp.status() === 200
  );
  await page.reload();
  await previewWait1;
  await expect(card).toHaveCount(0);

  const undoResp = await request.post("/api/inbox/auto_sort/undo", { headers, data: {} });
  expect(undoResp.ok()).toBeTruthy();

  const previewWait2 = page.waitForResponse(
    (resp) => resp.url().includes("/api/inbox/auto_sort/preview") && resp.status() === 200
  );
  await page.reload();
  await previewWait2;
  await expect(card).toBeVisible();
});
