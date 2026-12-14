import { Router, type Router as RouterType, type Request, type Response } from "express";
import { requireAuth } from "../middleware/requireAuth.js";
import { asyncHandler } from "../middleware/errorHandler.js";

/**
 * Voice input for the global search (CORE-484). Audio is never stored. The endpoint stays OFF
 * until a transcription provider with a DPA and zero retention is chosen (story open question),
 * so with no VOICE_TRANSCRIPTION_PROVIDER it answers "disabled" and 501.
 */
export const voiceRouter: RouterType = Router();

const enabled = (): boolean => Boolean(process.env.VOICE_TRANSCRIPTION_PROVIDER);

voiceRouter.get(
  "/voice/status",
  requireAuth,
  asyncHandler(async (_req: Request, res: Response) => {
    res.json({ enabled: enabled() });
  }),
);

voiceRouter.post(
  "/voice/transcribe",
  requireAuth,
  asyncHandler(async (_req: Request, res: Response) => {
    if (!enabled()) {
      res.status(501).json({ error: "Voice input is not enabled" });
      return;
    }
    // The provider adapter lands with the DPA decision; nothing is persisted here.
    res.status(501).json({ error: "No transcription provider adapter installed" });
  }),
);
