import { Router, type Router as RouterType, type Request, type Response } from "express";
import { asyncHandler } from "../middleware/errorHandler.js";
import { requireRole } from "../middleware/requireRole.js";
import { withTenant, tenantSlugFromHost } from "../db.js";
import { getDoctorsSummary } from "../db/doctorsSummary.js";

/** Owner Panel (CORE-670): the Doctors strip at the end of the Panel. Admin only. */
export const doctorsSummaryRouter: RouterType = Router();

// GET /api/v1/doctors/summary — { total, new, active, inactive }
doctorsSummaryRouter.get(
  "/doctors/summary",
  requireRole("admin"),
  asyncHandler(async (req: Request, res: Response) => {
    res.json(await withTenant(tenantSlugFromHost(req.hostname), (client) => getDoctorsSummary(client)));
  })
);
