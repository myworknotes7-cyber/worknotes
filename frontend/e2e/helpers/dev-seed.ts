import { expect, type APIRequestContext } from "@playwright/test";

type SeedOptions = {
  dataset?: string;
  reset?: boolean;
  attempts?: number;
  delayMs?: number;
  label?: string;
};

function buildSeedUrl(options: SeedOptions): string {
  const params = new URLSearchParams();
  if (options.dataset) {
    params.set("dataset", options.dataset);
  }
  if (options.reset ?? true) {
    params.set("reset", "1");
  }
  const query = params.toString();
  return query ? `/api/dev/seed?${query}` : "/api/dev/seed";
}

export async function devSeed(
  request: APIRequestContext,
  token: string,
  options: SeedOptions = {}
): Promise<void> {
  const attempts = options.attempts ?? 5;
  const delayMs = options.delayMs ?? 400;
  const label = options.label ?? "seed";
  const path = buildSeedUrl(options);
  const backendURL = (process.env.BACKEND_URL || "").replace(/\/$/, "");
  const url = backendURL ? `${backendURL}${path}` : path;

  let lastStatus = 0;
  let lastBody = "";

  for (let i = 0; i < attempts; i += 1) {
    const resp = await request.post(url, {
      headers: { Authorization: `Bearer ${token}` },
    });
    lastStatus = resp.status();

    if (resp.ok()) {
      return;
    }

    lastBody = await resp.text();
    const retryable = resp.status() >= 500 || resp.status() === 429;

    if (!retryable || i === attempts - 1) {
      expect(
        resp.ok(),
        `[${label}] dev/seed status=${lastStatus} body=${lastBody}`
      ).toBeTruthy();
    }

    await new Promise((resolve) => setTimeout(resolve, delayMs * (i + 1)));
  }

  throw new Error(
    `[${label}] dev/seed failed after ${attempts} attempts; status=${lastStatus} body=${lastBody}`
  );
}

type SeedE2EResponse = {
  manual_queue: { ids: number[]; primary_domain: string; primary_id: number; photo_id: number };
  observed_pdf: { ids: number[] };
  docs: { pdf_id: number; text_id: number; big_text_id: number };
  user_folders: { work_id: number; personal_id: number };
  user_docs: { md_id: number; txt_id: number };
  meta: { seed_version: string; created_at: string };
};

export async function devSeedE2E(
  request: APIRequestContext,
  token: string,
  label = "seed-e2e"
): Promise<SeedE2EResponse> {
  const backendURL = (process.env.BACKEND_URL || "").replace(/\/$/, "");
  const url = backendURL ? `${backendURL}/api/dev/seed_e2e` : "/api/dev/seed_e2e";
  const resp = await request.post(url, {
    headers: { Authorization: `Bearer ${token}` },
  });
  const body = await resp.text();
  console.log(`[${label}] dev/seed_e2e status=${resp.status()} body=${body}`);
  expect(resp.ok(), `[${label}] dev/seed_e2e failed: ${body}`).toBeTruthy();
  return JSON.parse(body) as SeedE2EResponse;
}
