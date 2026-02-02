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

async function runAudioPlayerFlow(page, request, label: string) {
  const tokenJson = await fetchToken(request, label);
  const token = tokenJson.access_token as string;

  await page.addInitScript(({ token }) => {
    localStorage.setItem("worknotes_token", token);
  }, { token });

  const seed = await devSeedE2E(request, token, label);
  expect(seed.manual_queue.ids.length).toBeGreaterThan(0);

  let audioId: number | null = null;
  for (const id of seed.manual_queue.ids) {
    const resp = await request.get(backendUrl(`/api/notes/${id}`), {
      headers: { Authorization: `Bearer ${token}` },
    });
    if (!resp.ok()) continue;
    const note = await resp.json();
    const type = String(note?.type || "").toLowerCase();
    const mime = String(note?.mime || "").toLowerCase();
    if (type === "audio" || type === "voice" || mime.startsWith("audio/")) {
      audioId = id;
      break;
    }
  }

  if (!audioId) {
    test.skip(true, "no audio note in manual queue seed");
  }

  await page.goto("/#/process");
  await expect(page.getByTestId("manual-queue")).toBeVisible({ timeout: 15000 });
  await expect(page.getByTestId(`manual-item-${audioId}`)).toBeVisible();

  await page.getByTestId(`manual-listen-${audioId}`).click();
  await expect(page.getByTestId("manual-focus")).toBeVisible();
  await expect(page.getByTestId("focus-audio-player")).toBeVisible();

  const audio = page.locator("[data-testid='focus-audio-player'] audio");
  await expect(audio).toHaveAttribute("src", `/api/files/${audioId}/download`);
}

test.describe("audio player", () => {
  test.setTimeout(120000);

  test("listen opens audio player in focus (tg webapp)", async ({ page, request }) => {
    await runAudioPlayerFlow(page, request, "audio-player-tg");
  });

  test("listen opens audio player in focus (browser)", async ({ page, request }) => {
    await page.unroute("https://telegram.org/js/telegram-web-app.js");
    await page.route("https://telegram.org/js/telegram-web-app.js", (route) => {
      route.fulfill({
        status: 200,
        contentType: "application/javascript",
        body: "",
      });
    });
    await page.addInitScript(() => {
      delete (window as any).Telegram;
    });

    await runAudioPlayerFlow(page, request, "audio-player-web");
  });
});
