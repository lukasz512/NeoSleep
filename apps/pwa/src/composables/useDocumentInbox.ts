/**
 * CORE-484: the file inbox behind the global search. A dropped or picked file becomes a
 * `document_inbox` row (private storage, 7 days), the API proposes patients from the file
 * NAME only, and a person approves every action. Module-level state so the drop zone in
 * GlobalSearch.vue and the palette share one file.
 */
import { computed, ref } from "vue";
import { apiFetch } from "./useApi";
import { filesFromTransfer } from "./useWorkAttachments";
import { putScanFile } from "../utils/scanUpload";

/** Mirrors the API (queries/documentInboxMatch.ts); the API checks again. */
export const INBOX_MAX_BYTES = 10 * 1024 * 1024;
export const INBOX_ACCEPT = "application/pdf,image/jpeg,image/png,image/heic";
const INBOX_TYPES = new Set(INBOX_ACCEPT.split(","));

/** Same roles as the API guard (requireStudyRole): reps get no "+", no drop zone and no pending list. */
export function canUseInbox(role: string | undefined): boolean {
  return role === "admin" || role === "doctor" || role === "manager";
}

export type InboxRejection = "type" | "size";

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

export type InboxPhase = "idle" | "uploading" | "ready" | "error";

const phase = ref<InboxPhase>("idle");
const documentId = ref<string | null>(null);
const filename = ref("");
const proposals = ref<InboxProposals | null>(null);
const rejected = ref<InboxRejection | null>(null);
const waiting = ref<InboxWaiting[]>([]);
const busy = ref(false);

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

/** Takes the first acceptable file: registers it, uploads straight to storage, loads the proposals. */
async function stage(files: readonly File[]): Promise<void> {
  const file = files[0];
  if (!file) return;
  rejected.value = inboxRejection(file);
  if (rejected.value) return;
  phase.value = "uploading";
  filename.value = file.name;
  proposals.value = null;
  documentId.value = null;
  try {
    const created = await json<{ id: string; upload: { signedUrl: string } }>("/api/v1/document-inbox", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ filename: file.name, mimeType: file.type, sizeBytes: file.size }),
    });
    if (!created) throw new Error("register failed");
    await putScanFile(created.upload.signedUrl, file, () => undefined);
    const confirmed = await apiFetch(`/api/v1/document-inbox/${created.id}/uploaded`, { method: "POST" });
    if (!confirmed.ok) throw new Error("confirm failed");
    documentId.value = created.id;
    await openProposals(created.id);
    void loadWaiting();
  } catch {
    phase.value = "error";
  }
}

async function openProposals(id: string): Promise<void> {
  const p = await json<InboxProposals>(`/api/v1/document-inbox/${id}/proposals`);
  if (!p) {
    phase.value = "error";
    return;
  }
  documentId.value = id;
  filename.value = p.filename;
  proposals.value = p;
  phase.value = "ready";
}

async function attach(patientId: string): Promise<boolean> {
  if (!documentId.value) return false;
  busy.value = true;
  try {
    const res = await apiFetch(`/api/v1/document-inbox/${documentId.value}/attach`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ patientId }),
    });
    if (res.ok) {
      reset();
      void loadWaiting();
    }
    return res.ok;
  } finally {
    busy.value = false;
  }
}

/** Dismiss deletes the file for good (the explicit "no"); closing the palette only hides the panel. */
async function dismiss(id: string | null = documentId.value): Promise<void> {
  if (!id) return;
  busy.value = true;
  try {
    const res = await apiFetch(`/api/v1/document-inbox/${id}`, { method: "DELETE" });
    if (res.ok && id === documentId.value) reset();
    await loadWaiting();
  } finally {
    busy.value = false;
  }
}

function reset(): void {
  phase.value = "idle";
  documentId.value = null;
  filename.value = "";
  proposals.value = null;
}

/** Drop handler for the whole window: a file opens the search with its proposals. */
async function stageFromDrop(data: DataTransfer | null): Promise<void> {
  const files = filesFromTransfer(data);
  if (!files.length) return;
  await stage(files);
}

export function useDocumentInbox() {
  return {
    phase,
    documentId,
    filename,
    proposals,
    rejected,
    waiting,
    busy,
    active: computed(() => phase.value !== "idle"),
    stage,
    stageFromDrop,
    loadWaiting,
    openProposals,
    attach,
    dismiss,
    reset,
  };
}
