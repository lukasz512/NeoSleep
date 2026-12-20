/**
 * ## Error notification display (do not change)
 * When the API returns JSON like `{"error":"..."}` or `{"message":"..."}`, the notification shows ONLY the
 * extracted string. Never show raw JSON in the notification. See foundation/docs/OBSERVABILITY_AND_LOGGING.md.
 *
 * ## Auth (ADR-020 — see docs/ADR-020-auth-token-rotation-no-cookies.md)
 * Two tokens, zero cookies anywhere (not just as a preference — cross-origin cookies
 * between this app's domain and the API's are what silently broke Safari/iOS sessions
 * before; see auth-token.spec.ts on the API side for the regression guard).
 *
 * - Access token: short-lived (15m), held only in the `accessToken` module variable
 *   below — never persisted, gone on reload by design. Sent as `Authorization: Bearer`.
 * - Refresh token: longer-lived (7d/30d), persisted in localStorage (APP_STORAGE_KEYS.refreshToken)
 *   so a reload doesn't force a re-login. Rotated on every use — see refreshAccessToken().
 *
 * fetchWithAuth attaches the access token to every request; on a 401 from a non-auth
 * endpoint it tries exactly one silent refresh (concurrent 401s share the same in-flight
 * refresh call via refreshPromise, so a burst of requests on boot never races two refresh
 * calls against the same rotating token — the second would look like token reuse and kill
 * the session; across tabs the same is ensured by a Web Lock, see withRefreshLock()).
 * Only if the server rejects the refresh does it clear both tokens and notify the auth store
 * so the router guard redirects to /login. Register the store-clear callback via
 * setAuthInterceptor() — called from stores/auth.ts after store creation.
 */
import { useLocalStorage } from "@vueuse/core";
import { ApiError, classifyStatus, createApiFetch, extractErrorMessage, isFieldErrorStatus, messageKeyForCode, reportCaught, type ApiFetchOptions } from "@api";
import { useGlobalLoaderStore } from "@stores";
import { getApiUrl } from "../config/env";
import { APP_STORAGE_KEYS } from "../config/storageKeys";
import { useNotifications } from "../composables/useNotifications";
import { onSessionReset, sessionGeneration } from "../utils/sessionReset";

export type { ApiFetchOptions };
export { extractErrorMessage };

let accessToken: string | null = null;
// flush "sync": refreshAccessToken() reads storage directly (other tabs write there), so
// this tab's own writes must land in storage at once, not on the next tick.
const refreshToken = useLocalStorage<string | null>(APP_STORAGE_KEYS.refreshToken, null, { flush: "sync" });

export function getAuthToken(): string | null {
  return accessToken;
}

export function setAuthToken(token: string): void {
  accessToken = token;
}

export function clearAuthToken(): void {
  accessToken = null;
}

export function getRefreshToken(): string | null {
  return refreshToken.value;
}

export function setRefreshToken(token: string | null): void {
  refreshToken.value = token;
}

// Registered lazily from stores/auth.ts to avoid circular imports.
let _clearAuth: (() => void) | null = null;

export function setAuthInterceptor(opts: { clearAuth: () => void }): void {
  _clearAuth = opts.clearAuth;
}

/** Auth endpoints are excluded so a 401 from one of these itself doesn't trigger a refresh
 *  attempt or clear the store mid-flow. */
const AUTH_PATHS = [
  "/api/v1/auth/login",
  "/api/v1/auth/google",
  "/api/v1/auth/logout",
  "/api/v1/auth/refresh",
];

function isAuthPath(url: string): boolean {
  return AUTH_PATHS.some((p) => url.includes(p));
}

/** At most one refresh in flight at a time — see the module doc comment above for why a
 *  second concurrent call would be fatal (rotation makes it look like token reuse). Every
 *  caller that 401s while a refresh is already running just awaits the same promise. */
let refreshPromise: Promise<RefreshOutcome> | null = null;

/** "unreachable" = network error / timeout: the session may be fine, so nobody is signed out. */
type RefreshOutcome = "refreshed" | "rejected" | "unreachable";

const REFRESH_LOCK = "neo:auth-refresh";

/** refreshPromise only dedupes within one tab, but every tab of this browser shares the
 *  one stored refresh token. Two tabs refreshing at once sent the same token twice; the
 *  server rotated it for the first and took the second for theft, killing the session
 *  (seen on pwa-dev, 2026-10-05). So tabs take turns through a Web Lock, and each reads
 *  the token from storage only once it holds the lock — by then it is the newest one. */
async function withRefreshLock<T>(fn: () => Promise<T>): Promise<T> {
  if (typeof navigator !== "undefined" && navigator.locks) {
    return navigator.locks.request(REFRESH_LOCK, fn);
  }
  return fn();
}

function readStoredRefreshToken(): string | null {
  try {
    return localStorage.getItem(APP_STORAGE_KEYS.refreshToken);
  } catch {
    return refreshToken.value;
  }
}

async function refreshAccessToken(): Promise<RefreshOutcome> {
  if (refreshPromise) return refreshPromise;
  const generation = sessionGeneration();
  refreshPromise = withRefreshLock(async (): Promise<RefreshOutcome> => {
    const current = readStoredRefreshToken();
    if (!current) return "rejected";
    try {
      const res = await fetch(`${getApiUrl()}/api/v1/auth/refresh`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ refresh_token: current }),
        // Same ceiling as every other request (REQUEST_TIMEOUT_MS below) — a hung
        // refresh would otherwise block every 401-retrying caller behind refreshPromise.
        signal: AbortSignal.timeout(REQUEST_TIMEOUT_MS),
      });
      if (res.status === 401 || res.status === 403) {
        accessToken = null;
        refreshToken.value = null;
        return "rejected";
      }
      if (!res.ok) return "unreachable";
      const data = (await res.json()) as { token: string; refresh_token: string };
      // CORE-658: the session was reset while this refresh was in flight (sign-out or user
      // switch) — its tokens belong to the previous session and must not be stored.
      if (generation !== sessionGeneration()) return "rejected";
      accessToken = data.token;
      refreshToken.value = data.refresh_token;
      return "refreshed";
    } catch (err) {
      // Network error / timeout, not an auth rejection — leave the refresh token alone so
      // the next request can simply try again rather than forcing a real re-login.
      reportCaught(err, { where: "useApi.refreshAccessToken", level: "warn" });
      return "unreachable";
    }
  });
  try {
    return await refreshPromise;
  } finally {
    refreshPromise = null;
  }
}

/**
 * No caller passes its own `init.signal` today, but a request that never
 * settles (server hangs, not just errors) would otherwise never reject
 * either — every awaiter downstream (loadData(), the router guard's
 * fetchSession(), ...) just hangs forever with it, with nothing to catch.
 * A hard ceiling here guarantees every request eventually settles one way
 * or another, so those callers' own try/catch/finally can actually run.
 */
const REQUEST_TIMEOUT_MS = 20_000;

/** Controllers of the requests running right now; aborted together when the session resets (CORE-658). */
const inFlight = new Set<AbortController>();

onSessionReset(() => {
  for (const controller of inFlight) controller.abort();
  inFlight.clear();
});

/**
 * Fetch wrapper: on a 401 from a non-auth endpoint, tries one silent token refresh
 * and retries the request before giving up and clearing the local auth store. Also
 * drives the global loader store so any in-flight apiFetch call is reflected
 * app-wide (AppButton reads this to disable itself while busy).
 */
async function fetchWithAuth(
  input: RequestInfo | URL,
  init?: RequestInit,
  trackLoader = true,
): Promise<Response> {
  const url =
    typeof input === "string"
      ? input
      : input instanceof URL
        ? input.toString()
        : (input as Request).url;

  const timeoutController = new AbortController();
  // CORE-658: a sign-out or user switch aborts what the previous session still has in flight.
  // Auth calls are exempt: the logout request itself must finish, and a login is the new session.
  const abortOnReset = !isAuthPath(url);
  if (abortOnReset) inFlight.add(timeoutController);
  const timeoutId = setTimeout(() => timeoutController.abort(), REQUEST_TIMEOUT_MS);
  if (init?.signal) {
    if (init.signal.aborted) timeoutController.abort();
    else init.signal.addEventListener("abort", () => timeoutController.abort(), { once: true });
  }

  function buildHeaders(): Headers {
    const headers = new Headers(init?.headers);
    if (accessToken) headers.set("Authorization", `Bearer ${accessToken}`);
    return headers;
  }

  const loader = trackLoader ? useGlobalLoaderStore() : null;
  loader?.startLoading();
  try {
    let res = await fetch(input, { ...init, headers: buildHeaders(), signal: timeoutController.signal });

    if (res.status === 401 && !isAuthPath(url)) {
      const outcome = await refreshAccessToken();
      // Reset during the refresh: this request belongs to the previous session — it must not
      // sign out whoever is signed in now, nor retry with tokens that are not its own.
      if (timeoutController.signal.aborted) throw new DOMException("Aborted", "AbortError");
      if (outcome === "refreshed") {
        res = await fetch(input, { ...init, headers: buildHeaders(), signal: timeoutController.signal });
      }
      // A refresh that couldn't reach the API is not a sign-out: the request fails, the session stays.
      if (res.status === 401 && outcome !== "unreachable") {
        clearAuthToken();
        refreshToken.value = null;
        _clearAuth?.();
      }
    }

    return res;
  } finally {
    inFlight.delete(timeoutController);
    clearTimeout(timeoutId);
    loader?.stopLoading();
  }
}

export const apiFetch = createApiFetch({
  getApiBase: getApiUrl,
  fetchFn: fetchWithAuth,
  onError: (path, status, message, errorMessageKey, info) => {
    // errorMessageKey (when the caller provides one) wins — AppNotifications.vue
    // translates it. `message` (the server's own error text, or a generic
    // "HTTP <code>" fallback — see extractErrorMessage) is always passed too,
    // as what shows if the key is absent or fails to resolve.
    const toShow = message || `Request failed: ${status} ${path}`;
    // An error naming a field (400 VALIDATION_ERROR, 409 EMAIL_IN_USE) is the
    // form's to show, on that field (NEO-109/NEO-111) — useEntitySubmit hands
    // it to FormRenderer instead of a toast.
    if (!(isFieldErrorStatus(status) && info?.field)) {
      // A code with its own message beats the caller's generic key (NEO-111).
      const key = messageKeyForCode(info?.code) ?? errorMessageKey;
      useNotifications().show(toShow, "error", key, { icon: "sad-cloud" });
    }
    // Every non-2xx apiFetch response is reported here, exactly once (NEO-81) —
    // callers' own `!res.ok` branches don't need to report the same failure again.
    reportCaught(
      new ApiError({
        kind: classifyStatus(status),
        message,
        status,
        code: info?.code ?? null,
        requestId: info?.requestId ?? null,
        path,
        method: info?.method ?? null,
      }),
      { where: "apiFetch" },
    );
  },
});

/**
 * apiFetch for work the user didn't ask for (a background sync): it never
 * drives the global loader, so buttons stay enabled while it runs, and never
 * toasts. Callers report failures themselves (CORE-67).
 */
export const backgroundApiFetch = createApiFetch({
  getApiBase: getApiUrl,
  fetchFn: (input, init) => fetchWithAuth(input, init, false),
});
