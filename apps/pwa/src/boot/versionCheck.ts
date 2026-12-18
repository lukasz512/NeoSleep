/**
 * Keeps the running bundle on the deployed app number (CORE-628).
 *
 * The installed app's window title comes from the manifest, which is never
 * precached and so is always current; the bundle behind the badge is served
 * by the service worker and can lag a deploy. Every build also writes
 * /version.json (same number, never cached). When it differs from the number
 * baked into this bundle, the page asks the service worker to update, and the
 * existing reload policy (serviceWorkerUpdate.ts) takes it from there.
 */
export const VERSION_FILE = "/version.json";

export type VersionAction = "none" | "update";

/** Local builds have no deployed counterpart, so they never chase a number. */
export function decideVersionAction(running: string, deployed: string | null): VersionAction {
  if (deployed === null || deployed === "" || deployed === running) return "none";
  return "update";
}

export function parseDeployedNumber(body: unknown): string | null {
  if (typeof body !== "object" || body === null) return null;
  const n = (body as Record<string, unknown>).number;
  return typeof n === "string" && /^\d+\.\d+\.\d+(\.\d+)?$/.test(n) ? n : null;
}

export async function fetchDeployedNumber(fetchFn: typeof fetch = fetch): Promise<string | null> {
  try {
    const res = await fetchFn(VERSION_FILE, { cache: "no-store" });
    return res.ok ? parseDeployedNumber(await res.json()) : null;
  } catch {
    // benign: offline or blocked — the next visibility change checks again
    return null;
  }
}

export const ACTED_KEY = "neo:version-acted-on";

/** True the first time this session sees a deployed number, false after: one reload attempt per number. */
export function markActedOn(deployed: string, storage: Pick<Storage, "getItem" | "setItem"> | null = safeSession()): boolean {
  if (!storage) return true;
  try {
    if (storage.getItem(ACTED_KEY) === deployed) return false;
    storage.setItem(ACTED_KEY, deployed);
  } catch {
    // benign: storage blocked — act (the router guard still prevents loops within a load)
  }
  return true;
}

function safeSession(): Storage | null {
  try {
    return typeof sessionStorage === "undefined" ? null : sessionStorage;
  } catch {
    return null;
  }
}
