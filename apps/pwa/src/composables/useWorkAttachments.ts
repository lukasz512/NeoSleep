/**
 * Screenshots and PDFs on a work item (CORE-192, docs/stories/work-board-task-form-attachments.md).
 * The checks mirror the API's (image/* or PDF, ≤ 10 MB) so a wrong file never leaves the device;
 * the API checks again. Files picked before the item exists wait here and upload after Create.
 */
import { onBeforeUnmount, ref } from "vue";

export const WORK_ATTACHMENT_MAX_BYTES = 10 * 1024 * 1024;
/** A screen recording may be this big; it goes straight to storage (CORE-590). */
export const WORK_VIDEO_MAX_BYTES = 100 * 1024 * 1024;
export const WORK_ATTACHMENT_ACCEPT = "image/*,application/pdf,video/*";

export type AttachmentRejection = "type" | "size";

export function attachmentRejection(file: File): AttachmentRejection | null {
  const video = isVideo(file.type);
  if (!/^image\/[a-z0-9.+-]+$/.test(file.type) && file.type !== "application/pdf" && !video) return "type";
  if (file.size < 1 || file.size > (video ? WORK_VIDEO_MAX_BYTES : WORK_ATTACHMENT_MAX_BYTES)) return "size";
  return null;
}

export function isVideo(mimeType: string): boolean {
  return /^video\/[a-z0-9.+-]+$/.test(mimeType);
}

/**
 * Up to `count` stills spread over a recording, as PNG files; Claude reads these, not the video (CORE-590).
 * Best effort: a browser that cannot decode the file yields none, the recording is stored either way.
 */
export async function extractVideoFrames(file: File, count = 3, loadTimeoutMs = 8000): Promise<File[]> {
  // A fresh, lazily-backed Blob of the picked file: the element below is fed a URL of our own object, never the picker value.
  const url = URL.createObjectURL(new Blob([file.slice(0, file.size, file.type)], { type: file.type }));
  try {
    // Only a same-document blob: URL ever reaches the element; anything else is refused (CodeQL js/xss-through-dom).
    if (!/^blob:/.test(url)) return [];
    const video = document.createElement("video");
    video.muted = true;
    video.playsInline = true;
    video.preload = "auto";
    video.src = /^blob:/.test(url) ? url : "";
    await new Promise<void>((resolve, reject) => {
      video.onloadeddata = () => resolve();
      video.onerror = () => reject(new Error("video not readable"));
      setTimeout(() => reject(new Error("video did not load")), loadTimeoutMs); // iOS may never fire either event
    });
    const duration = Number.isFinite(video.duration) && video.duration > 0 ? video.duration : 0;
    if (!duration || !video.videoWidth) return [];
    const scale = Math.min(1, 1280 / video.videoWidth);
    const canvas = document.createElement("canvas");
    canvas.width = Math.round(video.videoWidth * scale);
    canvas.height = Math.round(video.videoHeight * scale);
    const ctx = canvas.getContext("2d");
    if (!ctx) return [];
    const base = file.name.replace(/\.[^.]+$/, "");
    const frames: File[] = [];
    for (let i = 1; i <= count; i++) {
      const seeked = await new Promise<boolean>((resolve) => {
        video.onseeked = () => resolve(true);
        setTimeout(() => resolve(false), loadTimeoutMs); // iOS may never fire it; keep the frames so far
        video.currentTime = (duration * i) / (count + 1);
      });
      if (!seeked) break;
      ctx.drawImage(video, 0, 0, canvas.width, canvas.height);
      const blob = await new Promise<Blob | null>((resolve) => canvas.toBlob(resolve, "image/png"));
      if (blob) frames.push(new File([blob], `${base}-frame-${i}.png`, { type: "image/png" }));
    }
    return frames;
  } catch {
    return [];
  } finally {
    URL.revokeObjectURL(url);
  }
}

export function isImage(mimeType: string): boolean {
  return mimeType.startsWith("image/");
}

/** Files from a paste or drop; a pasted screenshot has no useful name, so it gets one. */
export function filesFromTransfer(data: DataTransfer | null): File[] {
  if (!data) return [];
  const files = Array.from(data.files);
  if (files.length) return files.map(namePasted);
  return Array.from(data.items)
    .filter((entry) => entry.kind === "file")
    .map((entry) => entry.getAsFile())
    .filter((file): file is File => file !== null)
    .map(namePasted);
}

function namePasted(file: File): File {
  if (file.name && file.name !== "image.png") return file;
  const ext = file.type.split("/")[1]?.replace(/[^a-z0-9]/g, "") || "png";
  const stamp = new Date().toISOString().slice(0, 19).replace(/[-:T]/g, "");
  return new File([file], `screenshot-${stamp}.${ext}`, { type: file.type });
}

export interface PendingAttachment {
  id: number;
  file: File;
  /** An object URL for the thumbnail; null for a PDF. */
  preview: string | null;
}

/** A queue of local files with thumbnails; object URLs are released on remove and unmount. */
export function usePendingAttachments() {
  const pending = ref<PendingAttachment[]>([]);
  const rejected = ref<AttachmentRejection | null>(null);
  let nextId = 1;

  /** Queues the acceptable files and returns them; `rejected` says why any were left out. */
  function add(files: readonly File[]): PendingAttachment[] {
    rejected.value = null;
    const added: PendingAttachment[] = [];
    for (const file of files) {
      const reason = attachmentRejection(file);
      if (reason) {
        rejected.value = reason;
        continue;
      }
      added.push({ id: nextId++, file, preview: isImage(file.type) ? URL.createObjectURL(file) : null });
    }
    pending.value.push(...added);
    return added;
  }

  function remove(id: number): void {
    const entry = pending.value.find((p) => p.id === id);
    if (entry?.preview) URL.revokeObjectURL(entry.preview);
    pending.value = pending.value.filter((p) => p.id !== id);
  }

  /** Swaps a queued file for an edited one (the marked-up screenshot), keeping its place. */
  function replace(id: number, file: File): void {
    const entry = pending.value.find((p) => p.id === id);
    if (!entry) return;
    if (entry.preview) URL.revokeObjectURL(entry.preview);
    entry.file = file;
    entry.preview = isImage(file.type) ? URL.createObjectURL(file) : null;
  }

  function clear(): void {
    for (const entry of pending.value) if (entry.preview) URL.revokeObjectURL(entry.preview);
    pending.value = [];
    rejected.value = null;
  }

  onBeforeUnmount(clear);

  return { pending, rejected, add, remove, replace, clear };
}
