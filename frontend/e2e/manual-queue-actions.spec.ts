import { expect, test } from "@playwright/test";
import { backendUrl } from "./helpers/backend-url";
import { devSeedE2E } from "./helpers/dev-seed";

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

  const seed = await devSeedE2E(request, token, "manual-actions");
  expect(seed.manual_queue.ids.length).toBeGreaterThanOrEqual(2);

  await page.goto("/#/process");
  await expect(page.getByTestId("manual-queue")).toBeVisible({ timeout: 15000 });

  const [firstId] = seed.manual_queue.ids;
  await expect(page.getByTestId(`manual-item-${firstId}`)).toBeVisible();

  await page.getByTestId(`manual-item-checkbox-${firstId}`).click();
  await expect(page.getByTestId("selection-toolbar")).toBeVisible({ timeout: 15000 });
  await page.getByTestId("action-selectall").click();

  await expect(page.getByTestId(`manual-item-checkbox-${firstId}`)).toBeChecked();

  await page.getByTestId("action-selectall").click();
  await expect(page.getByTestId("selection-toolbar")).toBeVisible();
  await expect(page.getByTestId("selection-hint")).toBeVisible();
  await expect(page.getByTestId("selection-actionbar")).toHaveCount(0);
  await expect(page.getByTestId(`manual-item-checkbox-${firstId}`)).not.toBeChecked();
});

test("Resolve modal cancel does not trap UI", async ({ page, request }) => {
  const tokenJson = await fetchToken(request, "manual-actions-cancel");
  const token = tokenJson.access_token as string;

  await page.addInitScript(({ token }) => {
    localStorage.setItem("worknotes_token", token);
  }, { token });

  await devSeedE2E(request, token, "manual-actions-cancel");

  await page.goto("/#/process");
  await expect(page.getByTestId("manual-queue")).toBeVisible({ timeout: 15000 });

  const firstItem = page.locator('[data-testid^="manual-item-"]').first();
  const id = (await firstItem.getAttribute("data-testid"))!.replace("manual-item-", "");

  await page.getByTestId(`manual-item-checkbox-${id}`).check();
  await page.getByTestId("action-focus").click();
  await expect(page.getByTestId("manual-focus")).toBeVisible();
  await page.getByTestId("manual-focus-resolve").click();
  await expect(page.getByTestId("resolve-modal")).toBeVisible();

  await page.getByTestId("resolve-cancel-button").click();
  await expect(page.getByTestId("resolve-modal")).toBeHidden();

  const checkbox = page.getByTestId(`manual-item-checkbox-${id}`);
  await expect(checkbox).toBeEnabled();
  await checkbox.check();
  await expect(checkbox).toBeChecked({ timeout: 15000 });
  await expect(page.getByTestId("selection-toolbar")).toBeVisible({ timeout: 15000 });
});

test("Resolve prefill uses primary domain", async ({ page, request }) => {
  const tokenJson = await fetchToken(request, "manual-resolve-prefill");
  const token = tokenJson.access_token as string;

  await page.addInitScript(({ token }) => {
    localStorage.setItem("worknotes_token", token);
  }, { token });

  const seed = await devSeedE2E(request, token, "manual-resolve-prefill");

  expect(seed.manual_queue.primary_domain).toBeTruthy();
  const domainsResp = await request.get(backendUrl("/api/domains"), {
    headers: { Authorization: `Bearer ${token}` },
  });
  expect(domainsResp.ok()).toBeTruthy();
  const domains = await domainsResp.json();
  expect(domains, "Need domain present in list").toContain(seed.manual_queue.primary_domain);

  await page.goto("/#/process");
  await expect(page.getByTestId("manual-queue")).toBeVisible({ timeout: 15000 });
  await expect(page.getByTestId(`manual-item-${seed.manual_queue.primary_id}`)).toBeVisible({ timeout: 15000 });

  await page.getByTestId(`manual-resolve-${seed.manual_queue.primary_id}`).click();
  const resolveModal = page.getByTestId("resolve-modal");
  let resolveOpened = false;
  try {
    await resolveModal.waitFor({ state: "visible", timeout: 2000 });
    resolveOpened = true;
  } catch {
    // Resolve modal might open after focus step.
  }

  if (!resolveOpened) {
    await expect(page.getByTestId("manual-focus")).toBeVisible();
    await page.getByTestId("manual-focus-resolve").click();
    await expect(resolveModal).toBeVisible();
  }
  await expect(page.getByTestId("resolve-domain-select")).toHaveValue(seed.manual_queue.primary_domain);
});

test("Bulk ignore uses per-item requests", async ({ page, request }) => {
  const tokenJson = await fetchToken(request, "manual-bulk-ignore");
  const token = tokenJson.access_token as string;

  await page.addInitScript(({ token }) => {
    localStorage.setItem("worknotes_token", token);
  }, { token });

  const seed = await devSeedE2E(request, token, "manual-bulk-ignore");
  expect(seed.manual_queue.ids.length).toBeGreaterThanOrEqual(2);

  const ignoreRequests: Array<{ noteId: number | null; ignored: boolean | null }> = [];
  page.on("request", (req) => {
    const url = req.url();
    if (req.method() === "POST" && url.includes("/api/inbox/auto_sort/ignore") && !url.includes("ignore_bulk")) {
      try {
        const body = JSON.parse(req.postData() || "{}");
        ignoreRequests.push({
          noteId: typeof body.note_id === "number" ? body.note_id : null,
          ignored: typeof body.ignored === "boolean" ? body.ignored : null,
        });
      } catch {
        ignoreRequests.push({ noteId: null, ignored: null });
      }
    }
  });

  await page.goto("/#/process");
  await expect(page.getByTestId("manual-queue")).toBeVisible({ timeout: 15000 });

  const selectedIds = seed.manual_queue.ids.slice(0, Math.min(3, seed.manual_queue.ids.length));
  for (const id of selectedIds) {
    await expect(page.getByTestId(`manual-item-${id}`)).toBeVisible();
    await page.getByTestId(`manual-item-checkbox-${id}`).check();
  }
  await expect(page.getByTestId("selection-toolbar")).toBeVisible();

  const ignoreResp = page.waitForResponse((resp) => resp.url().includes("/api/inbox/auto_sort/ignore"));
  await page.getByTestId("selection-ignore").click();
  await expect(await ignoreResp).toBeTruthy();

  await expect
    .poll(() => ignoreRequests.length, { timeout: 15000 })
    .toBe(selectedIds.length);
  const sentIds = ignoreRequests
    .map((entry) => entry.noteId)
    .filter((id): id is number => Number.isFinite(id));
  expect(sentIds.sort()).toEqual([...selectedIds].sort());
  expect(ignoreRequests.every((entry) => entry.ignored === true)).toBe(true);

  for (const id of selectedIds) {
    await expect(page.getByTestId(`manual-item-${id}`)).toBeHidden();
  }
});
