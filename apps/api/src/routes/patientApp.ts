import { Router, type Router as RouterType } from "express";
import { requirePatientAuth } from "../middleware/requirePatientAuth.js";
import { asyncHandler } from "../middleware/errorHandler.js";
import { tenantSlugFromHost, withTenant } from "../db.js";
import { buildPatientContext } from "../context/PatientContext.js";
import { getPatientSelf } from "../db/patientAuth.js";
import { NotFoundError } from "../errors.js";
import { withPatient } from "../patientApp/withPatient.js";
import {
  listPatientConsents,
  getPatientConsent,
  listPatientDocuments,
  getPatientDocument,
  listPatientStudies,
  getPatientStudy,
} from "../db/patientOwned.js";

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

/** Owner-scoped resources: the id in the URL names the resource, the owner is the token (ADR-030). */
router.get(
  "/patient-app/consents",
  requirePatientAuth,
  asyncHandler(async (req, res) => {
    res.json(await withPatient(req, (ctx, client) => listPatientConsents(client, ctx.patient.id)));
  })
);
router.get(
  "/patient-app/consents/:id",
  requirePatientAuth,
  asyncHandler(async (req, res) => {
    const row = await withPatient(req, (ctx, client) => getPatientConsent(client, ctx.patient.id, String(req.params.id)));
    if (!row) throw new NotFoundError("Consent not found");
    res.json(row);
  })
);
router.get(
  "/patient-app/documents",
  requirePatientAuth,
  asyncHandler(async (req, res) => {
    res.json(await withPatient(req, (ctx, client) => listPatientDocuments(client, ctx.patient.id)));
  })
);
router.get(
  "/patient-app/documents/:id",
  requirePatientAuth,
  asyncHandler(async (req, res) => {
    const row = await withPatient(req, (ctx, client) => getPatientDocument(client, ctx.patient.id, String(req.params.id)));
    if (!row) throw new NotFoundError("Document not found");
    res.json(row);
  })
);
router.get(
  "/patient-app/studies",
  requirePatientAuth,
  asyncHandler(async (req, res) => {
    res.json(await withPatient(req, (ctx, client) => listPatientStudies(client, ctx.patient.id)));
  })
);
router.get(
  "/patient-app/studies/:id",
  requirePatientAuth,
  asyncHandler(async (req, res) => {
    const row = await withPatient(req, (ctx, client) => getPatientStudy(client, ctx.patient.id, String(req.params.id)));
    if (!row) throw new NotFoundError("Study not found");
    res.json(row);
  })
);

export default router;
