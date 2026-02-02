import { test, expect } from "@playwright/test";
import { devSeedE2E } from "./helpers/dev-seed";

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

  const seed = await devSeedE2E(request, token, "observed-pattern");
  expect(seed.observed_pdf.ids.length).toBeGreaterThanOrEqual(5);

  await page.addInitScript(
    ({ token }) => {
      localStorage.setItem("worknotes_token", token);
    },
    { token }
  );
  return seed;
}

function parseCount(text: string): number {
  const match = text.match(/(\d+)/);
  return match ? Number(match[1]) : 0;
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
  expect(options.length, "Need domain options available").toBeGreaterThan(0);
  const choice = options.includes(preferred) ? preferred : options[0];
  await select.selectOption(choice);
  return choice;
}

test("manual queue observed pattern flow", async ({ page, request }) => {
  const seed = await authAndSeed(request, page);

  await page.goto("/#/");
  const inboxCount = page.getByTestId("inbox-count");
  await expect(inboxCount).toBeVisible({ timeout: 15000 });
  await expect.poll(async () => parseCount(await inboxCount.innerText()), { timeout: 15000 }).toBeGreaterThan(0);
  const inboxInitial = parseCount(await inboxCount.innerText());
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

  const pdfIds = seed.observed_pdf.ids.slice(0, 5);
  for (const id of pdfIds) {
    await expect(page.getByTestId(`manual-item-${id}`)).toBeVisible({ timeout: 15000 });
    await expect(page.getByTestId(`inbox-label-${id}`)).toContainText(".pdf");
  }

  for (const id of pdfIds) {
    await dismissRuleSuggestion(page);
    const noteId = id;

    await page.getByTestId(`manual-resolve-${noteId}`).click();
    const resolveModal = page.getByTestId("resolve-modal");
    let resolveOpened = false;
    try {
      await resolveModal.waitFor({ state: "visible", timeout: 2000 });
      resolveOpened = true;
    } catch {
      // Resolve modal might open after focus step.
    }

    if (!resolveOpened) {
      await expect(page.getByTestId("manual-focus")).toBeVisible({ timeout: 15000 });
      await page.getByTestId("manual-focus-resolve").click();
      await expect(resolveModal).toBeVisible();
    }
    await selectResolveDomain(page, "backend.local");
    await expect
      .poll(async () => page.getByTestId("resolve-domain-select").inputValue(), {
        timeout: 15000,
      })
      .not.toBe("");
    const ruleSelect = page.getByTestId("resolve-rule-select");
    const ruleOptions = ruleSelect.locator("option");
    await expect.poll(async () => ruleOptions.count(), { timeout: 15000 }).toBeGreaterThan(0);
    const values = await ruleOptions.evaluateAll((nodes) =>
      nodes.map((n) => n.getAttribute("value")).filter(Boolean)
    );
    if (values.length > 0) {
      await ruleSelect.selectOption(values[0] as string);
    }
    await expect(page.getByTestId("resolve-apply-button")).toBeEnabled({ timeout: 15000 });
    await page.getByTestId("resolve-apply-button").click();
    await expect(page.getByTestId("resolve-modal")).toBeHidden();
    await expect(page.getByTestId("selection-toolbar")).toBeVisible();
    await expect(page.getByTestId("selection-hint")).toBeVisible();
    await expect(page.getByTestId("selection-actionbar")).toHaveCount(0);
    await dismissRuleSuggestion(page);
  }

  const banner = page.getByTestId("observed-pattern-banner");
  await expect(banner).toBeVisible();
  await expect(banner).toContainText(".pdf");

  await page.getByTestId("observed-pattern-accept").click();
  await expect(banner).toBeHidden();

  for (const id of pdfIds) {
    await expect(page.getByTestId(`manual-item-${id}`)).toHaveCount(0);
  }

  await page.goto("/#/");
  await expect.poll(async () => parseCount(await inboxCount.innerText()), { timeout: 15000 }).toBeGreaterThan(0);
  const inboxAfter = parseCount(await inboxCount.innerText());
  const backendAfter =
    (await backendFolder.count()) > 0
      ? parseCount(await backendFolder.innerText())
      : 0;
  expect(inboxAfter).toBeLessThan(inboxInitial);
  expect(backendAfter).toBeGreaterThanOrEqual(backendInitial);
});
