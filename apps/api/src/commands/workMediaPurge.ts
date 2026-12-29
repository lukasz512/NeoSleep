import { deleteWorkMediaRow, listExpiredWorkMedia } from "../db/workBoard.js";
import { deletePartnerDocument } from "../services/partnerDocuments.js";

/**
 * CORE-590 retention (decision D3): a recording is deleted when its ticket closes, the frames cut
 * from it 30 days after. The object goes first and the row only after, so a failed storage delete
 * keeps the record and the next run retries. Safe to repeat.
 */
export interface WorkMediaPurgeResult {
  videos: number;
  frames: number;
  storageFailures: number;
}

export async function RunWorkMediaPurge(now: Date = new Date()): Promise<WorkMediaPurgeResult> {
  const result: WorkMediaPurgeResult = { videos: 0, frames: 0, storageFailures: 0 };
  for (const media of await listExpiredWorkMedia(now)) {
    try {
      await deletePartnerDocument(media.path);
    } catch (err) {
      result.storageFailures += 1;
      console.warn("[work-media-purge] object delete failed:", err instanceof Error ? err.message : String(err));
      continue;
    }
    await deleteWorkMediaRow(media.id);
    if (media.kind === "video") result.videos += 1;
    else result.frames += 1;
  }
  return result;
}
