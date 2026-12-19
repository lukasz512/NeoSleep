import { describe, it, expect, beforeEach, vi, afterEach } from "vitest";
import { createPinia, setActivePinia } from "pinia";
import { readFileSync } from "fs";
import path from "path";
import { fileURLToPath } from "url";
import { apiFetch, getRefreshToken, setAuthInterceptor, setRefreshToken } from "./useApi";
import { APP_STORAGE_KEYS } from "../config/storageKeys";
import { useNotifications } from "./useNotifications";
import { runSessionReset } from "../utils/sessionReset";

const __dirname = path.dirname(fileURLToPath(import.meta.url));

function fakeResponse(status: number, bodyText: string): Response {
  return {
    ok: false,
    status,
    statusText: `Status ${status}`,
    clone() {
      return this;
    },
    text: () => Promise.resolve(bodyText),
  } as unknown as Response;
}

describe("apiFetch", () => {
  beforeEach(() => {
    setActivePinia(createPinia());
    useNotifications().notifications.value = [];
  });

  afterEach(() => {
    vi.restoreAllMocks();
  });

  // Behavior contracted in foundation/docs/OBSERVABILITY_AND_LOGGING.md: on a
  // non-ok response, the notification shown to the user must be the extracted
  // error/message string, never the raw JSON body.
  describe("error notification display (see OBSERVABILITY_AND_LOGGING.md)", () => {
    it("extracts the `error` field from a JSON error body instead of showing raw JSON", async () => {
      vi.stubGlobal("fetch", vi.fn().mockResolvedValue(fakeResponse(400, JSON.stringify({ error: "Email is required." }))));

      await apiFetch("/api/v1/auth/forgot-password", { method: "POST" });

      const [notification] = useNotifications().notifications.value;
      expect(notification?.message).toBe("Email is required.");
    });

    it("falls back to the `message` field when `error` is absent", async () => {
      vi.stubGlobal("fetch", vi.fn().mockResolvedValue(fakeResponse(500, JSON.stringify({ message: "Something broke." }))));

      await apiFetch("/api/v1/leads");

      const [notification] = useNotifications().notifications.value;
      expect(notification?.message).toBe("Something broke.");
    });

    it("unwraps one level of double-encoded JSON (an error string that is itself JSON)", async () => {
      const doubleEncoded = JSON.stringify({ error: JSON.stringify({ error: "Invalid or expired reset link." }) });
      vi.stubGlobal("fetch", vi.fn().mockResolvedValue(fakeResponse(400, doubleEncoded)));

      await apiFetch("/api/v1/auth/reset-password", { method: "POST" });

      const [notification] = useNotifications().notifications.value;
      expect(notification?.message).toBe("Invalid or expired reset link.");
    });

    it("never shows raw markup (e.g. a framework's default HTML error page) in the notification", async () => {
      vi.stubGlobal("fetch", vi.fn().mockResolvedValue(fakeResponse(502, "<html><body>Bad Gateway</body></html>")));

      await apiFetch("/api/v1/leads");

      const [notification] = useNotifications().notifications.value;
      expect(notification?.message).not.toContain("<html>");
      expect(notification?.message).toBe("Status 502"); // falls back to res.statusText
    });
  });

  // pwa-dev 2026-10-05: two tabs refreshed with the same rotating token, the API took
  // the second for theft and the session died ("switched to Jan Kowalski").
  describe("silent token refresh", () => {
    const jsonResponse = (status: number, body: unknown) =>
      new Response(JSON.stringify(body), { status, headers: { "Content-Type": "application/json" } });

    afterEach(() => {
      setRefreshToken(null);
      setAuthInterceptor({ clearAuth: () => {} });
    });

    it("refreshes with the token in storage, i.e. the one another tab just rotated in", async () => {
      setRefreshToken("token-this-tab-saw");
      localStorage.setItem(APP_STORAGE_KEYS.refreshToken, "token-rotated-by-other-tab");
      const sent: string[] = [];
      let calls = 0;
      vi.stubGlobal("fetch", vi.fn(async (input: RequestInfo | URL, init?: RequestInit) => {
        if (String(input).includes("/auth/refresh")) {
          sent.push((JSON.parse(String(init?.body)) as { refresh_token: string }).refresh_token);
          return jsonResponse(200, { token: "access-2", refresh_token: "token-3" });
        }
        calls += 1;
        return calls === 1 ? jsonResponse(401, { error: "expired" }) : jsonResponse(200, { ok: true });
      }));

      const res = await apiFetch("/api/v1/leads", { handleErrors: false });

      expect(sent).toEqual(["token-rotated-by-other-tab"]);
      expect(res.status).toBe(200);
      expect(getRefreshToken()).toBe("token-3");
    });

    it("does not sign out when the refresh itself can't reach the API", async () => {
      setRefreshToken("still-valid");
      const clearAuth = vi.fn();
      setAuthInterceptor({ clearAuth });
      vi.stubGlobal("fetch", vi.fn(async (input: RequestInfo | URL) => {
        if (String(input).includes("/auth/refresh")) throw new TypeError("Failed to fetch");
        return jsonResponse(401, { error: "expired" });
      }));

      await apiFetch("/api/v1/leads", { handleErrors: false });

      expect(clearAuth).not.toHaveBeenCalled();
      expect(getRefreshToken()).toBe("still-valid");
    });

    it("signs out when the API rejects the refresh token", async () => {
      setRefreshToken("revoked");
      const clearAuth = vi.fn();
      setAuthInterceptor({ clearAuth });
      vi.stubGlobal("fetch", vi.fn(async () => jsonResponse(401, { error: "Session has been logged out." })));

      await apiFetch("/api/v1/leads", { handleErrors: false });

      expect(clearAuth).toHaveBeenCalledOnce();
      expect(getRefreshToken()).toBeNull();
    });
  });

  describe("JSDoc rule marker", () => {
    it("keeps the do-not-change rule documented for future readers", () => {
      const source = readFileSync(path.resolve(__dirname, "./useApi.ts"), "utf-8");
      expect(source).toContain("Error notification display (do not change)");
      expect(source).toContain("Never show raw JSON in the notification");
    });
  });
});

describe("in-flight requests on session reset (CORE-658)", () => {
  beforeEach(() => {
    setActivePinia(createPinia());
    useNotifications().notifications.value = [];
  });
  afterEach(() => {
    vi.restoreAllMocks();
  });

  /** A fetch that never answers until its signal aborts, like a slow server. */
  function hangingFetch() {
    return vi.fn((_url: unknown, init?: RequestInit) =>
      new Promise<Response>((_resolve, reject) => {
        init?.signal?.addEventListener("abort", () => reject(new DOMException("Aborted", "AbortError")), { once: true });
      }),
    );
  }

  it("@CORE-658 AC1 aborts every request still in flight when the session resets", async () => {
    const fetchMock = hangingFetch();
    vi.stubGlobal("fetch", fetchMock);
    const pending = apiFetch("/api/v1/patients");
    const assertion = expect(pending).rejects.toMatchObject({ kind: "timeout" });
    runSessionReset();
    await assertion;
  });

  it("@CORE-658 AC2 never aborts auth requests", async () => {
    let signal: AbortSignal | undefined;
    vi.stubGlobal(
      "fetch",
      vi.fn((_u: unknown, init?: RequestInit) => {
        signal = init?.signal ?? undefined;
        return Promise.resolve({ ok: true, status: 200, clone() { return this; }, text: () => Promise.resolve("{}") } as unknown as Response);
      }),
    );
    const pending = apiFetch("/api/v1/auth/logout", { method: "POST" });
    runSessionReset();
    await pending;
    expect(signal?.aborted).toBe(false);
  });

  it("@CORE-658 AC3 an aborted request shows no toast and does not refresh or sign out", async () => {
    const fetchMock = hangingFetch();
    vi.stubGlobal("fetch", fetchMock);
    const clearAuth = vi.fn();
    setAuthInterceptor({ clearAuth });
    const pending = apiFetch("/api/v1/patients").catch(() => "aborted");
    runSessionReset();
    expect(await pending).toBe("aborted");
    expect(useNotifications().notifications.value).toHaveLength(0);
    expect(clearAuth).not.toHaveBeenCalled();
    expect(fetchMock).toHaveBeenCalledTimes(1);
  });

  it("@CORE-658 AC4 a refresh that lands after the reset does not store its tokens", async () => {
    setRefreshToken("old-refresh");
    let releaseRefresh: (r: Response) => void = () => {};
    vi.stubGlobal(
      "fetch",
      vi.fn((url: unknown) => {
        if (String(url).includes("/auth/refresh")) return new Promise<Response>((resolve) => (releaseRefresh = resolve));
        return Promise.resolve({ ok: false, status: 401, clone() { return this; }, text: () => Promise.resolve("{}") } as unknown as Response);
      }),
    );
    const clearAuth = vi.fn();
    setAuthInterceptor({ clearAuth });
    const pending = apiFetch("/api/v1/patients").catch(() => "x");
    await vi.waitFor(() => expect(releaseRefresh).not.toBeUndefined());
    await new Promise((r) => setTimeout(r, 0));
    runSessionReset();
    releaseRefresh({ ok: true, status: 200, json: () => Promise.resolve({ token: "new-access", refresh_token: "new-refresh" }) } as unknown as Response);
    expect(await pending).toBe("x");
    expect(getRefreshToken()).not.toBe("new-refresh");
    expect(clearAuth).not.toHaveBeenCalled();
  });

  it("@CORE-658 AC5 requests started after the reset work normally", async () => {
    vi.stubGlobal(
      "fetch",
      vi.fn().mockResolvedValue({ ok: true, status: 200, clone() { return this; }, text: () => Promise.resolve("{}") } as unknown as Response),
    );
    runSessionReset();
    const res = await apiFetch("/api/v1/patients");
    expect(res.ok).toBe(true);
  });
});
