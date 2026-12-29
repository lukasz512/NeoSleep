import { Router, type Router as RouterType, type Request, type Response } from "express";
import { asyncHandler } from "../middleware/errorHandler.js";
import { requireRole } from "../middleware/requireRole.js";
import { ForbiddenError, ValidationError } from "../errors.js";
import { isPlatformStaff } from "../db.js";
import { listEventsByRequestId } from "../services/events.js";

export const eventsRouter: RouterType = Router();

// GET /api/v1/admin/events?request_id= — everything one request left behind (CORE-776). Platform staff only.
eventsRouter.get(
  "/admin/events",
  requireRole("admin", "manager", "support"),
  asyncHandler(async (req: Request, res: Response) => {
    if (!(await isPlatformStaff(req.user?.email))) throw new ForbiddenError("Platform staff only");
    const requestId = typeof req.query.request_id === "string" ? req.query.request_id : "";
    if (!/^[A-Za-z0-9._-]{1,128}$/.test(requestId)) throw new ValidationError("request_id is required");
    res.json({ events: await listEventsByRequestId(requestId) });
  })
);
