/**
 * CORE-484: voice input for the global search. Records in the browser, sends the clip to our
 * own API for transcription and keeps nothing: the audio chunks are dropped after the request.
 * The mic button only shows when the API reports a transcription provider is configured.
 */
import { ref } from "vue";
import { apiFetch } from "./useApi";

export type VoiceState = "idle" | "listening" | "working" | "denied" | "error";

const enabled = ref(false);
const state = ref<VoiceState>("idle");
let recorder: MediaRecorder | null = null;
let stream: MediaStream | null = null;
let chunks: Blob[] = [];

async function loadStatus(): Promise<void> {
  try {
    const res = await apiFetch("/api/v1/voice/status");
    enabled.value = res.ok && ((await res.json()) as { enabled?: boolean }).enabled === true;
  } catch {
    enabled.value = false;
  }
}

function release(): void {
  stream?.getTracks().forEach((t) => t.stop());
  stream = null;
  recorder = null;
  chunks = [];
}

/** Starts listening. Resolves false when the microphone is refused, so the caller can show the message. */
async function start(): Promise<boolean> {
  if (!navigator.mediaDevices?.getUserMedia) {
    state.value = "error";
    return false;
  }
  try {
    stream = await navigator.mediaDevices.getUserMedia({ audio: true });
  } catch {
    state.value = "denied";
    return false;
  }
  chunks = [];
  recorder = new MediaRecorder(stream);
  recorder.ondataavailable = (e: BlobEvent) => chunks.push(e.data);
  recorder.start();
  state.value = "listening";
  return true;
}

/** Stops, sends the clip, returns the transcript (or null). The clip is discarded either way. */
async function stop(): Promise<string | null> {
  const rec = recorder;
  if (!rec) return null;
  state.value = "working";
  const blob = await new Promise<Blob>((resolve) => {
    rec.onstop = () => resolve(new Blob(chunks, { type: rec.mimeType || "audio/webm" }));
    rec.stop();
  });
  release();
  try {
    const res = await apiFetch("/api/v1/voice/transcribe", { method: "POST", headers: { "Content-Type": blob.type }, body: blob });
    if (!res.ok) throw new Error("transcribe failed");
    const { text } = (await res.json()) as { text?: string };
    state.value = "idle";
    return text?.trim() || null;
  } catch {
    state.value = "error";
    return null;
  }
}

function reset(): void {
  release();
  state.value = "idle";
}

export function useVoiceInput() {
  return { enabled, state, loadStatus, start, stop, reset };
}
