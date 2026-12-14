import type { TenantContext } from "../context/TenantContext.js";
import { getIdentityIdForUser } from "../db/notification.js";
import { notify } from "./notify.js";
import { resolvePatientAudience } from "./audience.js";
import type { NotificationType } from "./catalog.js";

/**
 * NEO-326: one call for "something happened in this patient's case".
 * Recipients come from the audience policy (the patient's doctor, admins, the
 * managers of the patient's region); whoever did it is not told about their
 * own action. PHI-free: the row carries ids only, the bell joins the name at
 * read time.
 */
export async function notifyPatientEvent(
  ctx: TenantContext,
  type: NotificationType,
  input: { patientId: string; entityId: string; extraDoctorIdentityIds?: readonly string[]; meta?: Record<string, unknown> }
): Promise<void> {
  await notify(ctx.client, {
    type,
    recipients: await resolvePatientAudience(ctx.client, input.patientId, input.extraDoctorIdentityIds ?? []),
    entityId: input.entityId,
    link: { patientId: input.patientId },
    meta: input.meta,
    actorIdentityId: await getIdentityIdForUser(ctx.client, ctx.user.id),
  });
}
