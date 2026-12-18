import type { PoolClient } from "pg";
import type { TenantContext } from "../context/TenantContext.js";
import { insertAuditLog } from "../db.js";
import {
  cancelOpenPatientInvites,
  getLatestPatientInvite,
  getUsablePatientInviteByHash,
  insertPatientInvite,
  markPatientInviteUsed,
} from "../db/patientInvite.js";
import { getPatientTokenVersion } from "../db/patientAuth.js";
import { getPatientPdfContext } from "../db/patientPdfContext.js";
import { insertPatientEmailSend } from "../db/patientEmailSend.js";
import { requirePatientInScope } from "../queries/entityAccess.js";
import { AppError, NotFoundError } from "../errors.js";
import { sendPatientInviteEmail } from "../mailer.js";
import { generateToken } from "../utils/generateToken.js";
import { hashToken } from "../utils/hashToken.js";
import { maskEmail } from "../utils/maskEmail.js";
import { resolveSendLanguage } from "../utils/patientEmailLocale.js";
import { signPatientToken } from "../utils/jwt.js";

/**
 * NEO-295 — the one-time link that opens the patient app (ADR-030 rule 3).
 * The raw token lives only in the emailed URL fragment; the table keeps its
 * SHA-256 hash. Single use, expiring, revocable, and every failure is the
 * same 410 so a caller learns nothing about which tokens ever existed.
 */

export const PATIENT_INVITE_TTL_DAYS = 7;

export class PatientInviteInvalidError extends AppError {
  constructor() {
    super("This link is no longer valid", "LINK_INVALID", 410);
  }
}

export class PatientHasNoEmailForInviteError extends AppError {
  constructor() {
    super("This patient has no email address", "PATIENT_NO_EMAIL", 422);
  }
}

export class PatientInviteUnavailableError extends AppError {
  constructor() {
    super("The email could not be sent right now", "EMAIL_UNAVAILABLE", 503);
  }
}

function validTokenShape(token: string): boolean {
  return /^[A-Za-z0-9_-]{43}$/.test(token);
}

export async function SendPatientInviteCommand(
  ctx: TenantContext,
  patientId: string,
  frontendOrigin: string,
  body: { language?: unknown } = {}
): Promise<{ sent_to: string; expires_at: Date }> {
  const context = await getPatientPdfContext(ctx.client, patientId, ctx.user.id); // territory-checked
  if (!context) throw new NotFoundError("Patient", patientId);
  const email = context.patient_email?.trim();
  if (!email) throw new PatientHasNoEmailForInviteError();

  const language = resolveSendLanguage(body.language, context.patient_language, context.patient_region);
  const sentTo = maskEmail(email);
  await cancelOpenPatientInvites(ctx.client, patientId);
  const token = generateToken();
  const invite = await insertPatientInvite(ctx.client, {
    patientId,
    tokenHash: hashToken(token),
    expiresAt: new Date(Date.now() + PATIENT_INVITE_TTL_DAYS * 24 * 60 * 60 * 1000),
    sentToMasked: sentTo,
    createdBy: ctx.user.id,
  });

  // Fragment: never sent to a server, a log or a Referer header.
  const sent = await sendPatientInviteEmail(
    email,
    `${frontendOrigin}/patient-app#${token}`,
    {
      title: context.patient_salutation,
      firstName: context.patient_first_name,
      lastName: context.patient_last_name,
      language: language.language,
      region: language.region,
    },
    { name: context.organization_name, email: context.organization_email },
    { tenant: ctx.slug, kind: "patient_invite" },
    PATIENT_INVITE_TTL_DAYS
  );
  if (!sent) throw new PatientInviteUnavailableError(); // the tenant transaction rolls the invite back

  await insertPatientEmailSend(ctx.client, {
    patientId,
    sentBy: ctx.user.id,
    kind: "patient_invite",
    sentToMasked: sentTo,
    providerMessageId: sent,
  });
  await insertAuditLog(ctx.client, {
    user_id: ctx.user.id,
    action: "notify",
    entity_type: "PatientInvite",
    entity_id: invite.id,
    entity_after: { patient_id: patientId, channel: "email", sent_to: sentTo, expires_at: invite.expires_at.toISOString() },
    request_id: ctx.requestId,
  });
  return { sent_to: sentTo, expires_at: invite.expires_at };
}

export interface PatientInviteStatus {
  status: "none" | "sent" | "used" | "expired";
  sent_to?: string;
  sent_at?: Date;
}

/** What the clinic sees on the patient card. Plain row lookup behind the territory guard. */
export async function GetPatientInviteStatusQuery(ctx: TenantContext, patientId: string): Promise<PatientInviteStatus> {
  await requirePatientInScope(ctx, patientId);
  const invite = await getLatestPatientInvite(ctx.client, patientId);
  if (!invite) return { status: "none" };
  const status = invite.used_at ? "used" : invite.expires_at.getTime() <= Date.now() ? "expired" : "sent";
  return { status, ...(invite.sent_to_masked ? { sent_to: invite.sent_to_masked } : {}), sent_at: invite.created_at };
}

/** Public: trades a valid invite token for a patient access token. Single use. */
export async function RedeemPatientInviteCommand(client: PoolClient, tenantSlug: string, token: string): Promise<{ token: string }> {
  if (!validTokenShape(token)) throw new PatientInviteInvalidError();
  const invite = await getUsablePatientInviteByHash(client, hashToken(token));
  if (!invite) throw new PatientInviteInvalidError();
  const version = await getPatientTokenVersion(client, invite.patient_id);
  if (version === null) throw new PatientInviteInvalidError();
  await markPatientInviteUsed(client, invite.id);
  await insertAuditLog(client, {
    user_id: null,
    action: "login",
    entity_type: "PatientInvite",
    entity_id: invite.id,
    entity_after: { patient_id: invite.patient_id },
    request_id: null,
    metadata: { actor: "patient" },
  });
  return { token: signPatientToken({ id: invite.patient_id, tenant: tenantSlug, token_version: version }) };
}
