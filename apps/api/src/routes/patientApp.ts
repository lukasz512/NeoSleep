import { Router, type Router as RouterType } from "express";
import { requirePatientAuth } from "../middleware/requirePatientAuth.js";
import { asyncHandler } from "../middleware/errorHandler.js";
import { tenantSlugFromHost, withTenant } from "../db.js";
import { buildPatientContext } from "../context/PatientContext.js";
import { getPatientSelf } from "../db/patientAuth.js";
import { NotFoundError } from "../errors.js";

const router: RouterType = Router();

/** The caller's own identity — the first patient-app route (ADR-030). */
router.get(
  "/patient-app/me",
  requirePatientAuth,
  asyncHandler(async (req, res) => {
    const slug = tenantSlugFromHost(req.hostname);
    const me = await withTenant(slug, async (client) => {
      const ctx = await buildPatientContext(req, client, slug);
      const self = await getPatientSelf(client, ctx.patient.id);
      if (!self) throw new NotFoundError("Patient not found");
      return self;
    });
    res.json(me);
  })
);

export default router;
