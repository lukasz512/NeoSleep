/**
 * CORE-484 / CORE-512: the document inbox. A dropped or picked file becomes a `document_inbox`
 * row (private storage, 7 days). The API proposes patients from the file NAME only, the person
 * can also search a patient by hand, and nothing is attached without their approval.
 * Module-level state so the drop zone (GlobalSearch.vue), the palette shortcut and the Inbox
 * view share one waiting list.
 */
import { ref } from "vue";
import { apiFetch } from "./useApi";
import { filesFromTransfer } from "./useWorkAttachments";
import { putScanFile } from "../utils/scanUpload";
import { onSessionReset } from "../utils/sessionReset";

/** Mirrors the API (queries/documentInboxMatch.ts); the API checks again. */
export const INBOX_MAX_BYTES = 10 * 1024 * 1024;
export const INBOX_MAX_FILES = 5;
export const INBOX_ACCEPT = "application/pdf,image/jpeg,image/png,image/heic";
const INBOX_TYPES = new Set(INBOX_ACCEPT.split(","));

/** Same roles as the API guard (requireStudyRole): reps get no inbox, no drop zone and no pending line. */
export function canUseInbox(role: string | undefined): boolean {
  return role === "admin" || role === "doctor" || role === "manager";
}

export type InboxRejection = "type" | "size" | "count";

export function inboxRejection(file: File): InboxRejection | null {
  if (!INBOX_TYPES.has(file.type)) return "type";
  if (file.size < 1 || file.size > INBOX_MAX_BYTES) return "size";
  return null;
}

export interface InboxCandidate {
  id: string;
  label: string;
  hits: number;
}

export interface InboxProposals {
  documentId: string;
  filename: string;
  candidates: InboxCandidate[];
  leaderId: string | null;
  suggestedName: string | null;
}

export interface InboxWaiting {
  id: string;
  filename: string;
  expiresAt: string;
}

export interface InboxPatientHit {
  id: string;
  label: string;
  birthDate: string | null;
}

const waiting = ref<InboxWaiting[]>([]);
const rejected = ref<InboxRejection | null>(null);
const uploading = ref(0);
const failed = ref(false);
const busy = ref(false);

onSessionReset(() => {
  waiting.value = [];
  rejected.value = null;
  uploading.value = 0;
  failed.value = false;
  busy.value = false;
});

async function json<T>(path: string, init?: RequestInit): Promise<T | null> {
  const res = await apiFetch(path, init);
  if (!res.ok) return null;
  return res.status === 204 ? (null as T | null) : ((await res.json()) as T);
}

async function loadWaiting(): Promise<void> {
  try {
    const rows = await json<InboxWaiting[]>("/api/v1/document-inbox");
    if (rows) waiting.value = rows;
  } catch {
    // benign: the pending list is a convenience; offline or a failed call just leaves it as it was.
  }
}

async function uploadOne(file: File): Promise<boolean> {
  try {
    const created = await json<{ id: string; upload: { signedUrl: string } }>("/api/v1/document-inbox", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ filename: file.name, mimeType: file.type, sizeBytes: file.size }),
    });
    if (!created) return false;
    await putScanFile(created.upload.signedUrl, file, () => undefined);
    const confirmed = await apiFetch(`/api/v1/document-inbox/${created.id}/uploaded`, { method: "POST" });
    return confirmed.ok;
  } catch {
    return false;
  }
}

/**
 * Registers and uploads every acceptable file. A file of the wrong type or size, or more than
 * INBOX_MAX_FILES at once, is refused with a message and never reaches the API.
 * Resolves to how many files were stored.
 */
async function stageFiles(files: readonly File[]): Promise<number> {
  rejected.value = null;
  failed.value = false;
  if (!files.length) return 0;
  if (files.length > INBOX_MAX_FILES) {
    rejected.value = "count";
    return 0;
  }
  const refusal = files.map(inboxRejection).find((r) => r !== null) ?? null;
  if (refusal) {
    rejected.value = refusal;
    return 0;
  }
  uploading.value = files.length;
  let stored = 0;
  try {
    for (const file of files) {
      if (await uploadOne(file)) stored += 1;
      else failed.value = true;
      uploading.value -= 1;
    }
  } finally {
    uploading.value = 0;
    await loadWaiting();
  }
  return stored;
}

/** Drop handler for the whole window: the files go to the inbox, the caller decides what to show. */
async function stageFromDrop(data: DataTransfer | null): Promise<number> {
  return stageFiles(filesFromTransfer(data));
}

function getProposals(id: string): Promise<InboxProposals | null> {
  return json<InboxProposals>(`/api/v1/document-inbox/${id}/proposals`);
}

async function searchPatients(q: string, birthDate?: string): Promise<InboxPatientHit[]> {
  // POST body, never the URL (CORE-546): a name and birth date must not end up in logs or history.
  return (
    (await json<InboxPatientHit[]>("/api/v1/document-inbox/patient-search", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(birthDate ? { q, birthDate } : { q }),
    })) ?? []
  );
}

async function attach(id: string, patientId: string): Promise<boolean> {
  busy.value = true;
  try {
    const res = await apiFetch(`/api/v1/document-inbox/${id}/attach`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ patientId }),
    });
    if (res.ok) await loadWaiting();
    return res.ok;
  } finally {
    busy.value = false;
  }
}

/** Dismiss deletes the file for good (the explicit "no"). */
async function dismiss(id: string): Promise<boolean> {
  busy.value = true;
  try {
    const res = await apiFetch(`/api/v1/document-inbox/${id}`, { method: "DELETE" });
    await loadWaiting();
    return res.ok;
  } finally {
    busy.value = false;
  }
}

export function useDocumentInbox() {
  return {
    waiting,
    rejected,
    uploading,
    failed,
    busy,
    stageFiles,
    stageFromDrop,
    loadWaiting,
    getProposals,
    searchPatients,
    attach,
    dismiss,
  };
}

/** Whole days from now until `iso`, never negative. */
export function daysUntil(iso: string, now: number = Date.now()): number {
  return Math.max(0, Math.ceil((new Date(iso).getTime() - now) / 86_400_000));
}
