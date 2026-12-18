// Classification helpers of the dev UI smoke (CORE-416). Pure, so they are unit-tested
// without a browser (smoke-dev-ui.lib.test.mjs).

/** Fewer characters than this on a page means the app did not paint (a bare gradient shell). */
const MIN_REAL_TEXT = 40;

/** True when the page body holds no real content, e.g. the blank gradient seen on iPhone WebKit. */
export function isBlankText(text) {
  return String(text ?? "").replace(/\s+/g, " ").trim().length < MIN_REAL_TEXT;
}

/**
 * "problem" fails the smoke, "warning" only prints. A warn-level "Load failed" is a request the
 * browser could not complete (the WebKit blank, CORE-416), so it is a problem, not noise.
 */
export function classifyDiagnostic(entry) {
  const e = entry ?? {};
  if (e.level !== "warn") return "problem";
  if (/load failed/i.test(String(e.message ?? ""))) return "problem";
  return "warning";
}

/** A readable reason when the login call was refused, else null. */
export function loginFailure(status) {
  if (status === 429) return "login hit the rate limit (429): wait out the 15-minute window or raise LOGIN_RATE_LIMIT_MAX";
  if (status === 401 || status === 403) return `login was rejected (${status}): check the QA credentials`;
  return null;
}

/** The smoke signs in only while no session exists yet; later browsers reuse the stored one. */
export function needsLogin(sessionState) {
  return !sessionState;
}
