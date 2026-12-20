import { execFileSync } from "node:child_process";
import { chromium, type FullConfig } from "@playwright/test";
import { E2E_ADMIN_EMAIL, E2E_EMAIL as EMAIL, e2ePassword, ensureE2EPassword } from "./credentials";

/** Seeds the one deterministic user every auth.spec.ts scenario logs in as —
 *  see apps/api/scripts/seed-e2e-user.ts. Runs once before the whole suite,
 *  against whichever DATABASE_URL the API webServer process is using. */
function seedE2EUser(): void {
  const out = execFileSync("pnpm", ["--filter", "@neo/api", "seed:e2e-user"], {
    cwd: "../..",
    encoding: "utf8",
    stdio: ["ignore", "pipe", "inherit"],
  });
  // CORE-181: the seeded patient/doctor ids reach every test worker through env.
  const line = out.split("\n").find((l) => l.startsWith("E2E_SEED "));
  if (!line) throw new Error(`seed:e2e-user printed no E2E_SEED line:\n${out}`);
  const ids = JSON.parse(line.slice("E2E_SEED ".length)) as { patientId: string; practitionerId: string; inviteeId: string; patientInvites: Record<string, string[]> };
  process.env.E2E_PATIENT_ID = ids.patientId;
  process.env.E2E_PRACTITIONER_ID = ids.practitionerId;
  process.env.E2E_INVITEE_ID = ids.inviteeId;
  process.env.E2E_PATIENT_INVITES = JSON.stringify(ids.patientInvites);
}

/**
 * Loads /login and the e2e rep's home (/calendar — /dashboard is admin-only) once before any test runs. A cold Vite dev
 * server compiles every module on first request — each Vuetify component's
 * Sass alone took 13-16 s under parallel load — so whichever tests hit a page
 * first spent most of their 30 s budget waiting for the "load" event (NEO-56's
 * CI run: the first two chromium tests timed out in page.goto, and webkit's
 * two-login logout test ran out of time on its final reload). Vite keeps the
 * compiled modules in memory, so paying that cost here, with a generous
 * timeout, leaves the tests measuring the app instead of the compiler.
 * webServer is already up when globalSetup runs.
 */
async function warmUpDevServer(baseURL: string): Promise<void> {
  const browser = await chromium.launch();
  try {
    const page = await browser.newPage({ baseURL });
    page.setDefaultTimeout(180_000);
    await page.goto("/login");
    await page.getByLabel("Email", { exact: true }).fill(EMAIL);
    await page.getByLabel("Password", { exact: true }).fill(e2ePassword());
    await page.getByRole("button", { name: "Sign in" }).click();
    await page.waitForURL("**/calendar");
    await page.waitForLoadState("networkidle");
    // Public pages outside the logged-in shell compile separately — the
    // partner-registration specs' first page.goto timed out in WebKit on PR #233.
    // An invalid token is enough: the view and its children still get compiled.
    await page.goto("/partner-register?token=warm-up");
    await page.waitForLoadState("networkidle");

    // The admin specs (patient card, doctor card) start on pages the rep never opens, so they would
    // compile them cold inside a 30 s test budget. Open each once, in a fresh admin session.
    const adminContext = await browser.newContext({ baseURL });
    const admin = await adminContext.newPage();
    admin.setDefaultTimeout(180_000);
    await admin.goto("/login");
    await admin.getByLabel("Email", { exact: true }).fill(E2E_ADMIN_EMAIL);
    await admin.getByLabel("Password", { exact: true }).fill(e2ePassword());
    await admin.getByRole("button", { name: "Sign in" }).click();
    await admin.waitForURL((url) => !url.pathname.startsWith("/login"));
    await admin.waitForLoadState("load");
    for (const path of [`/patients/${process.env.E2E_PATIENT_ID}`, `/hcp/${process.env.E2E_INVITEE_ID}`, "/calendar"]) {
      await admin.goto(path);
      await admin.waitForLoadState("load");
    }
  } finally {
    await browser.close();
  }
}

export default async function globalSetup(config: FullConfig): Promise<void> {
  ensureE2EPassword();
  seedE2EUser();
  const baseURL = config.projects[0]?.use.baseURL;
  if (baseURL) await warmUpDevServer(baseURL);
}
