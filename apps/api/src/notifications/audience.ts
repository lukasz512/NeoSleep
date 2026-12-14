import type { PoolClient } from "pg";
import { DatabaseError } from "../errors.js";
import { NOTIFICATION_TYPES, type NotificationType } from "./catalog.js";

/**
 * Notification audience policy (NEO-326).
 *
 * One place decides who may receive which event, so no producer picks
 * recipients on its own:
 *   - admin   : everything, and only admins get tenant-wide events;
 *   - manager : events of their own region (identities.region match);
 *   - doctor  : events about themselves and their own patients, never about
 *               other doctors;
 *   - kam / msl / rep : staff — only what is addressed to them explicitly.
 *
 * Two layers use it: producers call resolveStaffAudience() to pick recipients,
 * and the inbox read path hides any row whose type the reader's roles may not
 * see (so rows delivered before this policy existed disappear too).
 */

export type AudienceRole = "admin" | "manager" | "kam" | "msl" | "rep" | "doctor";

const STAFF: readonly AudienceRole[] = ["admin", "manager", "kam", "msl", "rep"];
const EVERYONE: readonly AudienceRole[] = [...STAFF, "doctor"];

/** Roles that may ever see each event type. Exhaustive: adding a catalog type without a rule fails the build. */
export const TYPE_ROLES: Readonly<Record<NotificationType, readonly AudienceRole[]>> = {
  appointment_booked: EVERYONE,
  appointment_rescheduled: EVERYONE,
  appointment_cancelled: EVERYONE,
  appointment_patient_cannot_attend: EVERYONE,
  appointment_patient_unconfirmed: EVERYONE,
  appointment_patient_no_email: EVERYONE,
  partner_order_status_changed: EVERYONE,
  questionnaire_submitted: EVERYONE,
  device_order_placed: EVERYONE,
  patient_email_bounced: EVERYONE,
  problem_report_received: EVERYONE,
  problem_report_in_progress: EVERYONE,
  problem_report_closed: EVERYONE,
  appointment_completed: EVERYONE,
  patient_assigned: EVERYONE,
  sleep_study_added: EVERYONE,
  sleep_study_result_ready: EVERYONE,
  treatment_plan_changed: EVERYONE,
  patient_document_added: EVERYONE,
  // About a colleague, not about the reader's own patients: never for doctors.
  practitioner_invite_accepted: STAFF,
  // Triage queue of the platform: admins only.
  problem_report_new: ["admin"],
};

/** Types a reader holding exactly these roles must not see. Empty roles (no user_roles row) see everything addressed to them. */
export function hiddenTypesForRoles(roles: readonly string[]): NotificationType[] {
  if (roles.length === 0) return [];
  return NOTIFICATION_TYPES.filter((t) => !TYPE_ROLES[t].some((r) => roles.includes(r)));
}

export async function getRolesForIdentity(client: PoolClient, identityId: string): Promise<string[]> {
  try {
    const { rows } = await client.query<{ role: string }>(
      `SELECT DISTINCT ur.role
         FROM users u JOIN user_roles ur ON ur.user_id = u.id
        WHERE u.identity_id = $1`,
      [identityId]
    );
    return rows.map((r) => r.role);
  } catch (err) {
    throw new DatabaseError("getRolesForIdentity", err);
  }
}

export interface StaffAudienceInput {
  /** Region of whoever/whatever the event is about (identities.region). Null → no manager qualifies. */
  region: string | null;
  /** Treating doctors' identities — the event is about their own patient or themselves. */
  doctorIdentityIds?: readonly string[];
  /** Named people (e.g. the inviter). Kept only when they hold a staff role: a doctor is not told about colleagues. */
  extraStaffIdentityIds?: readonly string[];
  /** Admins are the default catch-all; a few events (the treating doctor only) switch them off. */
  admins?: boolean;
  managers?: boolean;
}

/**
 * Audience of an event about one patient: their assigned doctor, any extra
 * treating doctor (e.g. the visit's doctor), admins, and managers of the
 * patient's region. Never other doctors.
 */
export async function resolvePatientAudience(
  client: PoolClient,
  patientId: string,
  extraDoctorIdentityIds: readonly string[] = []
): Promise<string[]> {
  try {
    const { rows } = await client.query<{ region: string | null; doctor_identity_id: string | null }>(
      `SELECT i.region, pr.identity_id AS doctor_identity_id
         FROM patient p
         JOIN identities i ON i.id = p.identity_id
         LEFT JOIN practitioner pr ON pr.id = p.practitioner_id
        WHERE p.id = $1`,
      [patientId]
    );
    const row = rows[0];
    return resolveStaffAudience(client, {
      region: row?.region || null,
      doctorIdentityIds: [...extraDoctorIdentityIds, ...(row?.doctor_identity_id ? [row.doctor_identity_id] : [])],
    });
  } catch (err) {
    if (err instanceof DatabaseError) throw err;
    throw new DatabaseError("resolvePatientAudience", err);
  }
}

export async function resolveStaffAudience(client: PoolClient, input: StaffAudienceInput): Promise<string[]> {
  const out = new Set<string>(input.doctorIdentityIds ?? []);
  try {
    if (input.admins !== false) {
      const { rows } = await client.query<{ identity_id: string }>(
        `SELECT DISTINCT u.identity_id FROM users u JOIN user_roles ur ON ur.user_id = u.id AND ur.role = 'admin'
          WHERE u.deleted_at IS NULL AND u.status = 'active'`
      );
      for (const r of rows) out.add(r.identity_id);
    }
    if (input.managers !== false && input.region) {
      const { rows } = await client.query<{ identity_id: string }>(
        `SELECT DISTINCT u.identity_id
           FROM users u
           JOIN user_roles ur ON ur.user_id = u.id AND ur.role = 'manager'
           JOIN identities i ON i.id = u.identity_id
          WHERE u.deleted_at IS NULL AND u.status = 'active' AND lower(i.region) = lower($1)`,
        [input.region]
      );
      for (const r of rows) out.add(r.identity_id);
    }
    const extra = [...(input.extraStaffIdentityIds ?? [])];
    if (extra.length > 0) {
      const { rows } = await client.query<{ identity_id: string }>(
        `SELECT DISTINCT u.identity_id
           FROM users u JOIN user_roles ur ON ur.user_id = u.id AND ur.role IN ('admin','manager','kam','msl','rep')
          WHERE u.identity_id = ANY($1::uuid[]) AND u.deleted_at IS NULL AND u.status = 'active'`,
        [extra]
      );
      for (const r of rows) out.add(r.identity_id);
    }
  } catch (err) {
    throw new DatabaseError("resolveStaffAudience", err);
  }
  return [...out];
}
