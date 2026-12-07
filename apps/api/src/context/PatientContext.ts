import type { Request } from "express";
import type { PoolClient } from "pg";
import { AuthError } from "../errors.js";
import { getPatientTokenVersion } from "../db/patientAuth.js";

export interface PatientContext {
  slug: string;
  client: PoolClient;
  patient: { id: string };
}

/** Patient counterpart of TenantContext.buildContext (ADR-030): checks the token's tenant
 *  matches the host's tenant and its token_version matches the live row. A mismatch is 401. */
export async function buildPatientContext(req: Request, client: PoolClient, slug: string): Promise<PatientContext> {
  const p = req.patient;
  if (!p) throw new AuthError("Authentication required");
  if (p.tenant !== slug) throw new AuthError("Authentication required");
  const live = await getPatientTokenVersion(client, p.sub);
  if (live === null || live !== p.tokenVersion) {
    throw new AuthError("Session has been invalidated. Please log in again.");
  }
  return { slug, client, patient: { id: p.sub } };
}
