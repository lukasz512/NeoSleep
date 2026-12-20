/**
 * Which user-facing message fits an error (NEO-81) — pure, framework-free, so
 * both .vue components (via @neo/ui's useErrorText) and plain .ts code
 * (toasts, stores) pick the same i18n keys. Keys live in packages/i18n under
 * `common.error.*`.
 *
 * Only a request that never reached the server is described as a connection
 * problem — a 500 or an HTML-instead-of-JSON response is "a problem on our
 * side" (with a short reference the user can quote to support).
 */
import { isApiError } from "./errors";

export type ErrorMessageClass =
  | "network"
  | "unavailable"
  | "timeout"
  | "server"
  | "notFound"
  | "forbidden"
  | "invalid"
  | "rateLimited"
  | "unexpected";

export interface ErrorMessageKeys {
  cls: ErrorMessageClass;
  title: string;
  body: string;
  /** Short request id to quote to support — only for failures on our side. */
  reference: string | null;
}

/** First block of the request UUID — enough to find the row in diagnostics/logs, short enough to read out. */
export function shortRequestId(id: string | null | undefined): string | null {
  if (!id) return null;
  const head = id.split("-")[0] ?? id;
  return head.slice(0, 12) || null;
}

function isBrowserOffline(): boolean {
  return typeof navigator !== "undefined" && navigator.onLine === false;
}

/** Shown with the "unavailable" message, so a screenshot tells Łukasz it is the API (CORE-435). */
export const API_UNREACHABLE_CODE = "API-UNREACHABLE";

export function errorClassOf(err: unknown): ErrorMessageClass {
  if (!isApiError(err)) return "unexpected";
  switch (err.kind) {
    case "network":
      // CORE-435: an edge 503 (e.g. Cloud Run with billing off) carries no CORS headers, so the
      // browser reports it as a plain network error. When the browser itself is online the
      // fault is on our side, not the user's connection.
      return isBrowserOffline() ? "network" : "unavailable";
    case "timeout":
      return "timeout";
    case "rate_limited":
      return "rateLimited";
    case "server":
    case "bad_response":
      return "server";
    case "client":
      if (err.status === 404 || err.status === 410) return "notFound";
      if (err.status === 401 || err.status === 403) return "forbidden";
      return "invalid";
  }
}

/** 403 codes whose cause the user can't fix by signing in again — their own title/body under common.error.<key>. */
const FORBIDDEN_CODE_KEYS: Readonly<Record<string, string>> = {
  // CORE-173: the admins already got an automatic report.
  DOCTOR_NOT_LINKED: "accountNotLinked",
};

export function errorMessageKeys(err: unknown): ErrorMessageKeys {
  const cls = errorClassOf(err);
  const special = cls === "forbidden" && isApiError(err) && err.code ? FORBIDDEN_CODE_KEYS[err.code] : undefined;
  if (special) {
    return { cls, title: `common.error.${special}.title`, body: `common.error.${special}.body`, reference: null };
  }
  if (cls === "unavailable") {
    return { cls, title: "common.error.unavailable.title", body: "common.error.unavailable.body", reference: API_UNREACHABLE_CODE };
  }
  const withReference = cls === "server" || cls === "unexpected";
  return {
    cls,
    title: `common.error.${cls}.title`,
    body: `common.error.${cls}.body`,
    reference: withReference && isApiError(err) ? shortRequestId(err.requestId) : null,
  };
}

/**
 * For forms that show one i18n key: the class-specific body when the class says
 * something more useful than the form's own message (connection, timeout,
 * server, rate limit), otherwise the form's own fallback key.
 */
export function errorBodyKeyOr(err: unknown, fallbackKey: string): string {
  const cls = errorClassOf(err);
  if (cls === "network" || cls === "unavailable" || cls === "timeout" || cls === "server" || cls === "rateLimited") {
    return `common.error.${cls}.body`;
  }
  return fallbackKey;
}

export interface ErrorText {
  cls: ErrorMessageClass;
  title: string;
  body: string;
  /** Already-formatted "Reference: abc123" line, or "" when there is none. */
  reference: string;
}

/** Resolves the keys with any `t` (vue-i18n's composer or i18n.global.t). */
export function describeError(
  err: unknown,
  t: (key: string, params?: Record<string, unknown>) => string,
): ErrorText {
  const keys = errorMessageKeys(err);
  return {
    cls: keys.cls,
    title: t(keys.title),
    body: t(keys.body),
    reference: keys.reference ? t("common.error.reference", { id: keys.reference }) : "",
  };
}

/** One-line form for toasts: "Title. Body Reference: abc". */
export function describeErrorInline(
  err: unknown,
  t: (key: string, params?: Record<string, unknown>) => string,
): string {
  const text = describeError(err, t);
  return [`${text.title}.`, text.body, text.reference].filter(Boolean).join(" ");
}

/**
 * API error codes (AppError.code) that say something more precise than any
 * form's own "couldn't save" message — the toast shows this key instead of
 * the server's English text (NEO-111). Keys live in packages/i18n.
 */
const CODE_MESSAGE_KEYS: Readonly<Record<string, string>> = {
  EMAIL_IN_USE: "common.error.emailInUse",
};

/** The i18n key for an API error code, or null when the code has no dedicated message. */
export function messageKeyForCode(code: string | null | undefined): string | null {
  if (!code) return null;
  return CODE_MESSAGE_KEYS[code] ?? null;
}

/**
 * Statuses whose error body may name a form field the form should mark
 * instead of toasting: 400 VALIDATION_ERROR (NEO-109), 409 EMAIL_IN_USE (NEO-111).
 */
export function isFieldErrorStatus(status: number | undefined): boolean {
  return status === 400 || status === 409;
}
