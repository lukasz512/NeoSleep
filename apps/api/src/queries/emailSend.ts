import type { TenantContext } from "../context/TenantContext.js";
import { requirePatientInScope, requirePractitionerInScope } from "./entityAccess.js";
import { listEmailSends, type EmailClick, type EmailSendWithClick } from "../db/emailSend.js";
import { getPatientPdfContext } from "../db/patientPdfContext.js";
import { maskEmail } from "../utils/maskEmail.js";
import { patientEmailLocale } from "../utils/patientEmailLocale.js";

export type EmailClickView = Pick<EmailClick, "clicked_at" | "device_type" | "browser" | "browser_version" | "os" | "os_version">;

export type EmailSendView = Pick<
  EmailSendWithClick,
  "id" | "kind" | "sent_to_masked" | "status" | "status_detail" | "status_at" | "created_at" | "questionnaire_request_id" | "click_count"
> & { last_click: EmailClickView | null };

function toView(row: EmailSendWithClick): EmailSendView {
  const { id, kind, sent_to_masked, status, status_detail, status_at, created_at, questionnaire_request_id, click_count, last_click } = row;
  return {
    id,
    kind,
    sent_to_masked,
    status,
    status_detail,
    status_at,
    created_at,
    questionnaire_request_id,
    click_count,
    last_click: last_click
      ? {
          clicked_at: last_click.clicked_at,
          device_type: last_click.device_type,
          browser: last_click.browser,
          browser_version: last_click.browser_version,
          os: last_click.os,
          os_version: last_click.os_version,
        }
      : null,
  };
}

/**
 * The patient's email history behind the territory guard. No health data
 * and only masked addresses, so — like the QR link status — no audit_log
 * 'read' row (NEO-190). `recipient` is where the next email would go
 * (masked), or null when the record has no email (NEO-192).
 */
export async function GetPatientEmailSendsQuery(
  ctx: TenantContext,
  patientId: string
): Promise<{ recipient: string | null; language: string; sends: EmailSendView[] }> {
  await requirePatientInScope(ctx, patientId);
  const context = await getPatientPdfContext(ctx.client, patientId, ctx.user.id);
  const email = context?.patient_email?.trim();
  const rows = await listEmailSends(ctx.client, "patient", patientId);
  // CORE-268: the send dialog preselects the recipient's mail language.
  const language = patientEmailLocale(context?.patient_language ?? null, context?.patient_region ?? null);
  return { recipient: email ? maskEmail(email) : null, language, sends: rows.map(toView) };
}

/** NEO-280: the same history for a doctor, behind the practitioner territory guard. */
export async function GetPractitionerEmailSendsQuery(ctx: TenantContext, practitionerId: string): Promise<{ sends: EmailSendView[] }> {
  await requirePractitionerInScope(ctx, practitionerId);
  const rows = await listEmailSends(ctx.client, "practitioner", practitionerId);
  return { sends: rows.map(toView) };
}
