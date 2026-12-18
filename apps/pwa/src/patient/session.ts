import { ref, computed } from "vue";
import { defineStore } from "pinia";
import { useLocalStorage } from "@vueuse/core";
import { createApiFetch, reportCaught } from "@api";
import { getApiUrl } from "../config/env";
import { APP_STORAGE_KEYS } from "../config/storageKeys";

/**
 * The patient's session (ADR-031). Same two-token shape as the staff session (ADR-020): a 15-minute access token held
 * in memory only, and a rotating refresh token in localStorage under its own key. Nothing here touches the staff
 * auth store, so a patient and a staff member can never see each other's data through a shared token.
 */
let accessToken: string | null = null;
const refreshToken = useLocalStorage<string | null>(APP_STORAGE_KEYS.patientRefreshToken, null, { flush: "sync" });

type RefreshOutcome = "refreshed" | "rejected" | "unreachable";
let refreshPromise: Promise<RefreshOutcome> | null = null;
const REFRESH_LOCK = "neo:patient-refresh";
const REQUEST_TIMEOUT_MS = 20_000;

async function withLock<T>(fn: () => Promise<T>): Promise<T> {
  if (typeof navigator !== "undefined" && navigator.locks) return navigator.locks.request(REFRESH_LOCK, fn);
  return fn();
}

function storedRefresh(): string | null {
  try {
    return localStorage.getItem(APP_STORAGE_KEYS.patientRefreshToken);
  } catch {
    return refreshToken.value;
  }
}

function adopt(data: { token: string; refresh_token: string }): void {
  accessToken = data.token;
  refreshToken.value = data.refresh_token;
}

async function refreshSession(): Promise<RefreshOutcome> {
  if (refreshPromise) return refreshPromise;
  refreshPromise = withLock(async (): Promise<RefreshOutcome> => {
    const current = storedRefresh();
    if (!current) return "rejected";
    try {
      const res = await fetch(`${getApiUrl()}/api/v1/public/patient-auth/refresh`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ refresh_token: current }),
        signal: AbortSignal.timeout(REQUEST_TIMEOUT_MS),
      });
      if (res.status === 401 || res.status === 403) {
        accessToken = null;
        refreshToken.value = null;
        return "rejected";
      }
      if (!res.ok) return "unreachable";
      adopt((await res.json()) as { token: string; refresh_token: string });
      return "refreshed";
    } catch (err) {
      reportCaught(err, { where: "patient.refreshSession", level: "warn" });
      return "unreachable";
    }
  });
  try {
    return await refreshPromise;
  } finally {
    refreshPromise = null;
  }
}

let onSessionLost: (() => void) | null = null;

async function fetchAsPatient(input: RequestInfo | URL, init?: RequestInit): Promise<Response> {
  const withAuth = (): RequestInit => {
    const headers = new Headers(init?.headers);
    if (accessToken) headers.set("Authorization", `Bearer ${accessToken}`);
    return { ...init, headers, signal: init?.signal ?? AbortSignal.timeout(REQUEST_TIMEOUT_MS) };
  };
  let res = await fetch(input, withAuth());
  if (res.status === 401) {
    const outcome = await refreshSession();
    if (outcome === "refreshed") res = await fetch(input, withAuth());
    if (res.status === 401 && outcome !== "unreachable") {
      accessToken = null;
      refreshToken.value = null;
      onSessionLost?.();
    }
  }
  return res;
}

/** apiFetch for the patient app: patient token, one silent refresh, no staff interceptors. */
export const patientApiFetch = createApiFetch({ getApiBase: getApiUrl, fetchFn: fetchAsPatient });

const JSON_HEADERS = { "Content-Type": "application/json" };

export const usePatientSession = defineStore("patientSession", () => {
  const checked = ref(false);
  const authenticated = ref(false);
  onSessionLost = () => {
    authenticated.value = false;
  };

  const isAuthenticated = computed(() => authenticated.value);

  /** Boot: a stored refresh token becomes an access token, or the patient is signed out. */
  async function restore(): Promise<boolean> {
    if (checked.value) return authenticated.value;
    if (storedRefresh()) {
      const outcome = await refreshSession();
      authenticated.value = outcome === "refreshed" || (outcome === "unreachable" && Boolean(storedRefresh()));
    }
    checked.value = true;
    return authenticated.value;
  }

  async function requestCode(email: string, language: string): Promise<boolean> {
    const res = await patientApiFetch("/api/v1/public/patient-auth/code", {
      method: "POST",
      headers: JSON_HEADERS,
      body: JSON.stringify({ email, language }),
      handleErrors: false,
    });
    return res.ok;
  }

  /** True when the code was right. A wrong code is a normal outcome, not an exception. */
  async function verifyCode(email: string, code: string): Promise<boolean> {
    const res = await patientApiFetch("/api/v1/public/patient-auth/verify", {
      method: "POST",
      headers: JSON_HEADERS,
      body: JSON.stringify({ email, code }),
      handleErrors: false,
    });
    if (!res.ok) return false;
    adopt((await res.json()) as { token: string; refresh_token: string });
    authenticated.value = true;
    checked.value = true;
    return true;
  }

  /** The invite link's one-time token; false when the link is no longer valid. */
  async function redeemInvite(token: string): Promise<boolean> {
    const res = await patientApiFetch("/api/v1/public/patient-invite/redeem", {
      method: "POST",
      headers: JSON_HEADERS,
      body: JSON.stringify({ token }),
      handleErrors: false,
    });
    if (!res.ok) return false;
    adopt((await res.json()) as { token: string; refresh_token: string });
    authenticated.value = true;
    checked.value = true;
    return true;
  }

  async function signOut(): Promise<void> {
    const current = storedRefresh();
    accessToken = null;
    refreshToken.value = null;
    authenticated.value = false;
    if (current) {
      await patientApiFetch("/api/v1/public/patient-auth/logout", {
        method: "POST",
        headers: JSON_HEADERS,
        body: JSON.stringify({ refresh_token: current }),
        handleErrors: false,
      }).catch((err) => reportCaught(err, { where: "patient.signOut", level: "warn" }));
    }
  }

  return { checked, isAuthenticated, restore, requestCode, verifyCode, redeemInvite, signOut };
});
