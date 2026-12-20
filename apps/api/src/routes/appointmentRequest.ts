import { Router, type Router as RouterType, type Request } from "express";
import { asyncHandler } from "../middleware/errorHandler.js";
import { requireAuth } from "../middleware/requireAuth.js";
import { withTenant, tenantSlugFromHost } from "../db.js";
import { buildContext, type TenantContext } from "../context/TenantContext.js";
import { CreateAppointmentCommand } from "../commands/appointment.js";
import { newAppointmentEffects, deliverAppointmentPatientEmail } from "../commands/appointmentPatient.js";
import { resolveFrontendOrigin } from "../utils/frontendOrigin.js";
import { assertCanSeePatient } from "../queries/entityAccess.js";
import { ForbiddenError, NotFoundError, ValidationError, ConflictError } from "../errors.js";
import { routeParam } from "./utils.js";
import { listStaffRequests, getStaffRequest, closeRequest, type StaffRequestRow } from "../db/appointmentRequestStaff.js";

/**
 * NEO-338: the clinic answers a patient's visit request. Confirm books the chosen one of the patient's
 * preferred times through the same command the calendar uses (scope, double-booking, patient email),
 * decline closes it. Reading and answering follow the patient access policy (CORE-104).
 */
export const appointmentRequestRouter: RouterType = Router();

const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const STATUSES = new Set(["pending", "confirmed", "declined", "cancelled"]);

function idParam(req: Request): string {
  const id = routeParam(req, "id")?.trim() ?? "";
  if (!UUID_RE.test(id)) throw new ValidationError("Invalid request id");
  return id;
}

async function canSee(ctx: TenantContext, row: StaffRequestRow): Promise<boolean> {
  try {
    await assertCanSeePatient(ctx, { id: row.patient_id, practitioner_id: row.practitioner_id, territory_id: row.territory_id });
    return true;
  } catch (err) {
    if (err instanceof NotFoundError || err instanceof ForbiddenError) return false;
    throw err;
  }
}

appointmentRequestRouter.get(
  "/appointment-requests",
  requireAuth,
  asyncHandler(async (req, res) => {
    const status = typeof req.query.status === "string" ? req.query.status : null;
    if (status !== null && !STATUSES.has(status)) throw new ValidationError("status is not valid", "status");
    const patientId = typeof req.query.patient_id === "string" ? req.query.patient_id : null;
    if (patientId !== null && !UUID_RE.test(patientId)) throw new ValidationError("patient_id must be a UUID", "patient_id");
    const slug = tenantSlugFromHost(req.hostname);
    const items = await withTenant(slug, async (client) => {
      const ctx = await buildContext(req, client, slug);
      const rows = await listStaffRequests(client, status, patientId);
      const out: StaffRequestRow[] = [];
      for (const row of rows) if (await canSee(ctx, row)) out.push(row);
      return out;
    });
    res.json(items);
  })
);

appointmentRequestRouter.post(
  "/appointment-requests/:id/confirm",
  requireAuth,
  asyncHandler(async (req, res) => {
    const id = idParam(req);
    const body = (req.body ?? {}) as Record<string, unknown>;
    const slug = tenantSlugFromHost(req.hostname);
    const effects = newAppointmentEffects();
    const result = await withTenant(slug, async (client) => {
      const ctx = await buildContext(req, client, slug);
      const row = await getStaffRequest(client, id);
      if (!row || !(await canSee(ctx, row))) throw new NotFoundError("Request", id);
      if (row.status !== "pending") throw new ConflictError("This request was already answered");
      const chosen = typeof body.start_at === "string" ? new Date(body.start_at).getTime() : NaN;
      const slot = row.preferred_slots.find((s) => new Date(s).getTime() === chosen);
      if (!slot) throw new ValidationError("start_at must be one of the patient's preferred times", "start_at");
      const appointment = await CreateAppointmentCommand(
        ctx,
        {
          patient_id: row.patient_id,
          practitioner_id: typeof body.practitioner_id === "string" ? body.practitioner_id : undefined,
          start_at: slot,
          duration_minutes: typeof body.duration_minutes === "number" ? body.duration_minutes : undefined,
          grant_access: body.grant_access === true,
        },
        effects,
      );
      if (!(await closeRequest(client, id, "confirmed", appointment.id))) throw new ConflictError("This request was already answered");
      return { request_id: id, status: "confirmed" as const, appointment };
    });
    for (const plan of effects.patientEmails) await deliverAppointmentPatientEmail(slug, plan, resolveFrontendOrigin(req));
    res.json(result);
  })
);

appointmentRequestRouter.post(
  "/appointment-requests/:id/decline",
  requireAuth,
  asyncHandler(async (req, res) => {
    const id = idParam(req);
    const slug = tenantSlugFromHost(req.hostname);
    await withTenant(slug, async (client) => {
      const ctx = await buildContext(req, client, slug);
      const row = await getStaffRequest(client, id);
      if (!row || !(await canSee(ctx, row))) throw new NotFoundError("Request", id);
      if (!(await closeRequest(client, id, "declined", null))) throw new ConflictError("This request was already answered");
    });
    res.json({ request_id: id, status: "declined" });
  })
);
