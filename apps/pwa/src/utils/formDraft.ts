import { APP_STORAGE_KEYS } from "../config/storageKeys";

/**
 * Unsaved form input kept on the device (CORE-563), so a reload, a killed
 * background tab or a phone call does not cost the rep what they typed.
 *
 * - Scope "local" survives closing the app; scope "session" (patient forms,
 *   D2 of ux-a11y-pwa-r1) lives only as long as the tab.
 * - The key names the signed-in user, the form and the record, so one user's
 *   draft is never offered to another and a draft of record A never fills B.
 * - Only the changed fields are stored; a draft older than DRAFT_TTL_MS is
 *   neither offered nor kept.
 * - Storage that is blocked or full is ignored: the form works as before.
 */
export type DraftScope = "local" | "session";

export interface FormDraft {
  values: Record<string, unknown>;
  savedAt: number;
}

export const FORM_DRAFT_TTL_MS = 7 * 24 * 60 * 60 * 1000;
const PREFIX = APP_STORAGE_KEYS.formDraftPrefix;

export function formDraftKey(userId: string, formKey: string, recordId?: string | null): string {
  return `${PREFIX}${userId}:${formKey}:${recordId ?? "new"}`;
}

function storageFor(scope: DraftScope): Storage | null {
  try {
    return scope === "session" ? sessionStorage : localStorage;
  } catch {
    // benign: storage blocked (private mode, site data off) — no drafts.
    return null;
  }
}

export function saveFormDraft(scope: DraftScope, key: string, values: Record<string, unknown>, now = Date.now()): void {
  const store = storageFor(scope);
  if (!store) return;
  try {
    if (Object.keys(values).length === 0) store.removeItem(key);
    else store.setItem(key, JSON.stringify({ values, savedAt: now } satisfies FormDraft));
  } catch {
    // benign: storage full — the draft just is not kept.
  }
}

export function loadFormDraft(scope: DraftScope, key: string, now = Date.now()): FormDraft | null {
  const store = storageFor(scope);
  if (!store) return null;
  try {
    const raw = store.getItem(key);
    if (!raw) return null;
    const parsed: unknown = JSON.parse(raw);
    if (!parsed || typeof parsed !== "object") return null;
    const { values, savedAt } = parsed as Partial<FormDraft>;
    if (!values || typeof values !== "object" || typeof savedAt !== "number") return null;
    if (now - savedAt >= FORM_DRAFT_TTL_MS) {
      store.removeItem(key);
      return null;
    }
    return { values, savedAt };
  } catch {
    // benign: a corrupt entry — behave as if there is no draft.
    return null;
  }
}

export function clearFormDraft(scope: DraftScope, key: string): void {
  try {
    storageFor(scope)?.removeItem(key);
  } catch {
    // benign: storage unavailable — nothing to clear.
  }
}

/** Sign-out: every draft of every form, in both scopes. */
export function clearAllFormDrafts(): void {
  for (const scope of ["local", "session"] as const) {
    const store = storageFor(scope);
    if (!store) continue;
    try {
      for (let i = store.length - 1; i >= 0; i--) {
        const key = store.key(i);
        if (key?.startsWith(PREFIX)) store.removeItem(key);
      }
    } catch {
      // benign: storage unavailable — nothing to clear.
    }
  }
}

/** Drops drafts older than the TTL; run once on page load. */
export function purgeExpiredFormDrafts(now = Date.now()): void {
  for (const scope of ["local", "session"] as const) {
    const store = storageFor(scope);
    if (!store) continue;
    try {
      for (let i = store.length - 1; i >= 0; i--) {
        const key = store.key(i);
        if (key?.startsWith(PREFIX)) loadFormDraft(scope, key, now);
      }
    } catch {
      // benign: storage unavailable — nothing to purge.
    }
  }
}
