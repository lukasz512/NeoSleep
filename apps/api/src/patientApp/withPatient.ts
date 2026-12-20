import type { Request } from "express";
import type { PoolClient } from "pg";
import { tenantSlugFromHost, withTenant } from "../db.js";
import { buildPatientContext, type PatientContext } from "../context/PatientContext.js";

/** Runs `fn` in the caller's tenant with the patient resolved from the verified token (ADR-030).
 *  The owner id always comes from `ctx.patient.id`, never from the URL. */
export async function withPatient<T>(
  req: Request,
  fn: (ctx: PatientContext, client: PoolClient) => Promise<T>,
): Promise<T> {
  const slug = tenantSlugFromHost(req.hostname);
  return withTenant(slug, async (client) => {
    const ctx = await buildPatientContext(req, client, slug);
    return fn(ctx, client);
  });
}
