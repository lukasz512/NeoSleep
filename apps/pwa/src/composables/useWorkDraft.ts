/**
 * Autosave of the New item draft (CORE-595, P2): a ticket dictated on a phone must survive a
 * closed dialog, a swiped-away tab or a lock screen. One draft, in localStorage, restored when
 * the New item dialog opens and removed once the ticket is created or the draft is discarded.
 */
import { APP_STORAGE_KEYS } from "../config/storageKeys";

export interface WorkDraft {
  team: string;
  note: string;
  title: string;
  problem: string;
  change: string;
  done_when: string;
}

const TEXT_FIELDS = ["note", "title", "problem", "change", "done_when"] as const;

/** Nothing typed yet (the team alone is not a draft). */
export function isBlankDraft(draft: WorkDraft): boolean {
  return TEXT_FIELDS.every((name) => !draft[name].trim());
}

export function loadWorkDraft(): WorkDraft | null {
  try {
    const raw = localStorage.getItem(APP_STORAGE_KEYS.workDraft);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as Partial<Record<keyof WorkDraft, unknown>>;
    const text = (value: unknown): string => (typeof value === "string" ? value : "");
    const draft: WorkDraft = {
      team: text(parsed.team),
      note: text(parsed.note),
      title: text(parsed.title),
      problem: text(parsed.problem),
      change: text(parsed.change),
      done_when: text(parsed.done_when),
    };
    return isBlankDraft(draft) ? null : draft;
  } catch {
    return null; // benign: storage blocked or the saved text is not ours; the dialog opens blank
  }
}

export function saveWorkDraft(draft: WorkDraft): void {
  try {
    if (isBlankDraft(draft)) localStorage.removeItem(APP_STORAGE_KEYS.workDraft);
    else localStorage.setItem(APP_STORAGE_KEYS.workDraft, JSON.stringify(draft));
  } catch {
    // benign: storage is blocked or full; the draft lasts while the dialog is open
  }
}

export function clearWorkDraft(): void {
  try {
    localStorage.removeItem(APP_STORAGE_KEYS.workDraft);
  } catch {
    // benign: nothing stored then
  }
}
