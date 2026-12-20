import { mkdirSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import type { Page } from "@playwright/test";

/** Claims the next unused invite across all workers: an atomic mkdir per token, namespaced by this run's first token. */
function claimInvite(browser: string): string {
  const invites = (JSON.parse(process.env.E2E_PATIENT_INVITES ?? "{}") as Record<string, string[]>)[browser] ?? [];
  const run = join(tmpdir(), `neo-e2e-patient-${browser}-${invites[0]?.slice(0, 12)}`);
  mkdirSync(run, { recursive: true });
  for (let i = 0; i < invites.length; i++) {
    try {
      mkdirSync(join(run, String(i)));
      return invites[i]!;
    } catch {
      // benign: already claimed by another test, try the next one
    }
  }
  throw new Error("no patient invite left");
}

/** Signs the page in as the seeded e2e patient through a single-use invite link (what the emailed link does). */
export async function signInAsPatient(page: Page, browser: string): Promise<void> {
  await page.goto(`/patient-app#${claimInvite(browser)}`);
  await page.waitForURL((url) => url.pathname === "/p");
}
