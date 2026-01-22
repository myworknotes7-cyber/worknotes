import { test, expect } from "@playwright/test";

const backendBase =
  process.env.E2E_BACKEND_URL ||
  process.env.BACKEND_URL ||
  "http://127.0.0.1:8000";

function backendUrl(path: string): string {
  const base = backendBase.replace(/\/$/, "");
  const p = path.startsWith("/") ? path : `/${path}`;
  return `${base}${p}`;
}

async function authAndSeed(request, page) {
  const tgUserId = Date.now() + Math.floor(Math.random() * 1000);
  const tokenResp = await request.post(
    backendUrl(`/api/dev/token?tg_user_id=${tgUserId}`)
  );
  expect(tokenResp.ok()).toBeTruthy();
  const tokenJson = await tokenResp.json();
  const token = tokenJson.access_token as string;

  const seedResp = await request.post(backendUrl("/api/dev/seed?reset=1"), {
    headers: { Authorization: `Bearer ${token}` },
  });
  expect(seedResp.ok()).toBeTruthy();

  await page.addInitScript(
    ({ token }) => {
      localStorage.setItem("worknotes_token", token);
    },
    { token }
  );
}

function parseCount(text: string): number {
  const match = text.match(/(\d+)/);
  return match ? Number(match[1]) : 0;
}

function extractNoteId(testId: string | null): number {
  const match = testId?.match(/manual-item-(\d+)/);
  if (!match) throw new Error(`Unexpected test id: ${testId}`);
  return Number(match[1]);
}

async function dismissRuleSuggestion(page) {
  const sheet = page.getByTestId("rule-suggestion");
  if (await sheet.count()) {
    await page.getByTestId("rule-suggestion-cancel").click();
    await expect(sheet).toBeHidden();
  }
}

async function selectResolveDomain(page, preferred: string) {
  const select = page.getByTestId("resolve-domain-select");
  await expect(select).toBeEnabled();
  const options = await select.locator("option").evaluateAll((nodes) =>
    nodes.map((node) => node.value).filter(Boolean)
  );
  if (!options.length) {
    test.skip(true, "No domain options available");
    return "";
  }
  const choice = options.includes(preferred) ? preferred : options[0];
  await select.selectOption(choice);
  return choice;
}

test("manual queue observed pattern flow", async ({ page, request }) => {
  await authAndSeed(request, page);

  await page.goto("/#/");
  const inboxTile = page.getByTestId("tile-inbox");
  await expect(inboxTile).toBeVisible({ timeout: 15000 });
  await expect.poll(async () => parseCount(await inboxTile.innerText()), { timeout: 15000 }).toBeGreaterThan(0);
  const inboxInitial = parseCount(await inboxTile.innerText());
  const backendFolder = page
    .getByRole("button", { name: /backend\.local/i })
    .first();
  const backendInitial =
    (await backendFolder.count()) > 0
      ? parseCount(await backendFolder.innerText())
      : 0;

  await page.goto("/#/process");
  await expect(page.getByTestId("manual-queue")).toBeVisible({ timeout: 15000 });

  const manualItems = page.locator("[data-testid^='manual-item-']");
  await expect.poll(() => manualItems.count(), { timeout: 15000 }).toBeGreaterThan(4);

  const pdfItems = manualItems.filter({ hasText: ".pdf" });
  await expect.poll(() => pdfItems.count(), { timeout: 15000 }).toBeGreaterThan(4);

  for (let i = 0; i < 5; i += 1) {
    await dismissRuleSuggestion(page);
    const item = pdfItems.nth(0);
    const testId = await item.getAttribute("data-testid");
    const noteId = extractNoteId(testId);

    await page.getByTestId(`manual-item-checkbox-${noteId}`).check();
    await expect(page.getByTestId("selection-toolbar")).toBeVisible();

    await page.getByTestId("selection-resolve").click();
    await expect(page.getByTestId("resolve-modal")).toBeVisible();
    await selectResolveDomain(page, "backend.local");
    const ruleSelect = page.getByTestId("resolve-rule-select");
    const ruleOptions = ruleSelect.locator("option");
    if ((await ruleOptions.count()) > 1) {
      const ruleValue = await ruleOptions.nth(1).getAttribute("value");
      if (ruleValue) {
        await ruleSelect.selectOption(ruleValue);
      }
    }
    await expect(page.getByTestId("resolve-apply-button")).toBeEnabled();
    await page.getByTestId("resolve-apply-button").click();
    await expect(page.getByTestId("resolve-modal")).toBeHidden();
    await expect(page.getByTestId("selection-toolbar")).toHaveCount(0);
    await dismissRuleSuggestion(page);
  }

  const banner = page.getByTestId("observed-pattern-banner");
  await expect(banner).toBeVisible();
  await expect(banner).toContainText(".pdf");

  await page.getByTestId("observed-pattern-accept").click();
  await expect(banner).toBeHidden();

  await expect(pdfItems).toHaveCount(0);

  await page.goto("/#/");
  await expect.poll(async () => parseCount(await inboxTile.innerText()), { timeout: 15000 }).toBeGreaterThan(0);
  const inboxAfter = parseCount(await inboxTile.innerText());
  const backendAfter =
    (await backendFolder.count()) > 0
      ? parseCount(await backendFolder.innerText())
      : 0;
  expect(inboxAfter).toBeLessThan(inboxInitial);
  expect(backendAfter).toBeGreaterThanOrEqual(backendInitial);
});
