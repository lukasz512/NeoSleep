import { Router, type Router as RouterType } from "express";
import { requirePatientAuth } from "../middleware/requirePatientAuth.js";
import { asyncHandler } from "../middleware/errorHandler.js";
import { tenantSlugFromHost, withTenant } from "../db.js";
import { buildPatientContext } from "../context/PatientContext.js";
import { getPatientSelf } from "../db/patientAuth.js";
import {
  getPatientHome,
  listPatientAppointments,
  listAppointmentRequests,
  insertAppointmentRequest,
  cancelAppointmentRequest,
} from "../db/patientAppointments.js";
import { NotFoundError, ValidationError } from "../errors.js";
import { withPatient } from "../patientApp/withPatient.js";
import {
  listPatientConsents,
  getPatientConsent,
  listPatientDocuments,
  getPatientDocument,
  listPatientStudies,
  getPatientStudy,
  listPatientNotifications,
  markPatientNotificationRead,
} from "../db/patientOwned.js";
import { listPatientTasks, startPatientTasks } from "../patientApp/tasks.js";
import { listNights, parseNight, saveNight } from "../patientApp/nights.js";

const router: RouterType = Router();

/** What the patient can still fill in or sign (NEO-347), and a single-use link into the same flow the clinic QR opens. */
router.get(
  "/patient-app/tasks",
  requirePatientAuth,
  asyncHandler(async (req, res) => {
    const items = await withPatient(req, (ctx, client) => listPatientTasks(client, ctx.patient.id));
    res.json({ items });
  })
);
router.post(
  "/patient-app/tasks/start",
  requirePatientAuth,
  asyncHandler(async (req, res) => {
    const raw: unknown = req.body?.keys;
    const keys = Array.isArray(raw) ? raw.filter((k): k is string => typeof k === "string") : null;
    const out = await withPatient(req, (ctx, client) => startPatientTasks(client, ctx.patient.id, keys));
    res.json(out);
  })
);

/** The patient's notices, newest first, with the unread count (NEO-346). */
router.get(
  "/patient-app/notifications",
  requirePatientAuth,
  asyncHandler(async (req, res) => {
    const items = await withPatient(req, (ctx, client) => listPatientNotifications(client, ctx.patient.id));
    res.json({ items, unread: items.filter((n) => n.read_at === null).length });
  })
);
router.post(
  "/patient-app/notifications/:id/read",
  requirePatientAuth,
  asyncHandler(async (req, res) => {
    const row = await withPatient(req, (ctx, client) => markPatientNotificationRead(client, ctx.patient.id, String(req.params.id)));
    if (!row) throw new NotFoundError("Notification not found");
    res.json(row);
  })
);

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
      const home = await getPatientHome(client, ctx.patient.id);
      return { ...self, first_name: home?.first_name ?? null };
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

router.get(
  "/patient-app/appointments",
  requirePatientAuth,
  asyncHandler(async (req, res) => {
    res.json(await withPatient(req, (ctx, client) => listPatientAppointments(client, ctx.patient.id)));
  })
);

const MAX_SLOTS = 3;
const MAX_NOTE = 500;

/** 1..3 distinct future ISO times; anything else is a 400 naming the field. */
function parseSlots(raw: unknown): string[] {
  if (!Array.isArray(raw) || raw.length < 1 || raw.length > MAX_SLOTS) {
    throw new ValidationError(`slots must hold 1 to ${MAX_SLOTS} preferred times`, "slots");
  }
  const out = raw.map((v) => {
    const t = typeof v === "string" ? Date.parse(v) : NaN;
    if (Number.isNaN(t)) throw new ValidationError("slots must be ISO date-times", "slots");
    if (t <= Date.now()) throw new ValidationError("slots must be in the future", "slots");
    return new Date(t).toISOString();
  });
  return [...new Set(out)];
}

router.get(
  "/patient-app/appointment-requests",
  requirePatientAuth,
  asyncHandler(async (req, res) => {
    res.json(await withPatient(req, (ctx, client) => listAppointmentRequests(client, ctx.patient.id)));
  })
);
router.post(
  "/patient-app/appointment-requests",
  requirePatientAuth,
  asyncHandler(async (req, res) => {
    const body = (req.body ?? {}) as { slots?: unknown; note?: unknown };
    const slots = parseSlots(body.slots);
    if (body.note !== undefined && body.note !== null && (typeof body.note !== "string" || body.note.length > MAX_NOTE)) {
      throw new ValidationError(`note must be text up to ${MAX_NOTE} characters`, "note");
    }
    const note = typeof body.note === "string" && body.note.trim() ? body.note.trim() : null;
    const row = await withPatient(req, (ctx, client) => insertAppointmentRequest(client, ctx.patient.id, slots, note));
    res.status(201).json(row);
  })
);
router.post(
  "/patient-app/appointment-requests/:id/cancel",
  requirePatientAuth,
  asyncHandler(async (req, res) => {
    const row = await withPatient(req, (ctx, client) => cancelAppointmentRequest(client, ctx.patient.id, String(req.params.id)));
    if (!row) throw new NotFoundError("Request not found");
    res.json(row);
  })
);

/** Self-reported nights (NEO-348): one row per date, last write wins. */
router.get(
  "/patient-app/nights",
  requirePatientAuth,
  asyncHandler(async (req, res) => {
    res.json({ items: await withPatient(req, (ctx, client) => listNights(client, ctx.patient.id)) });
  })
);
router.post(
  "/patient-app/nights",
  requirePatientAuth,
  asyncHandler(async (req, res) => {
    const night = parseNight(req.body);
    res.status(201).json(await withPatient(req, (ctx, client) => saveNight(client, ctx.patient.id, night)));
  })
);

export default router;
