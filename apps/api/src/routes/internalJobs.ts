import { Router, type Router as RouterType, type Request, type Response } from "express";
import { asyncHandler } from "../middleware/errorHandler.js";
import { requireInternalJobSecret } from "../middleware/requireInternalJobSecret.js";
import { RunNotificationTickAllTenants } from "../commands/notificationTick.js";
import { RunWorkMediaPurge } from "../commands/workMediaPurge.js";
import { RunDocumentInboxPurgeAllTenants } from "../commands/documentInboxPurge.js";

/** Machine-to-machine job endpoints, called by GitHub Actions cron (INTERNAL_JOB_SECRET). */
export const internalJobsRouter: RouterType = Router();

// POST /api/v1/internal/jobs/document-inbox/purge: CORE-484, deletes files nobody approved within 7 days.
internalJobsRouter.post(
  "/internal/jobs/document-inbox/purge",
  requireInternalJobSecret,
  asyncHandler(async (_req: Request, res: Response) => {
    res.json(await RunDocumentInboxPurgeAllTenants());
  })
);

// POST /api/v1/internal/jobs/notifications/tick: CORE-3, daily (for now) by
// .github/workflows/notification-tick.yml.
internalJobsRouter.post(
  "/internal/jobs/notifications/tick",
  requireInternalJobSecret,
  asyncHandler(async (_req: Request, res: Response) => {
    res.json(await RunNotificationTickAllTenants());
  })
);

// POST /api/v1/internal/jobs/work-media/purge: CORE-590, recordings of closed tickets go, their frames 30 days later.
internalJobsRouter.post(
  "/internal/jobs/work-media/purge",
  requireInternalJobSecret,
  asyncHandler(async (_req: Request, res: Response) => {
    res.json(await RunWorkMediaPurge());
  })
);
