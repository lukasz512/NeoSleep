import type { PoolClient } from "pg";
import { DatabaseError } from "../errors.js";

/**
 * A doctor's login (users) and their practitioner record must share one
 * identity (ADR-014): the access policy finds "my patients" through it
 * (queries/entityAccess.ts). CORE-173: a split pair locked Dra. Lorena out of
 * every screen, so the invite flows check the link before they commit.
 */
export async function isUserLinkedToPractitioner(
  client: PoolClient,
  userId: string,
  practitionerId: string
): Promise<boolean> {
  try {
    const { rows } = await client.query<{ linked: boolean }>(
      `SELECT EXISTS (
         SELECT 1 FROM users u JOIN practitioner p ON p.identity_id = u.identity_id
          WHERE u.id = $1 AND p.id = $2
       ) AS linked`,
      [userId, practitionerId]
    );
    return rows[0]?.linked ?? false;
  } catch (err) {
    throw new DatabaseError("isUserLinkedToPractitioner", err);
  }
}

/**
 * NEO-310: may this existing user be given the doctor role? It needs an
 * active practitioner record (not inactive, data consent not withdrawn,
 * NEO-314) on the same identity (CORE-173) and the partner
 * agreement the doctor signed in the invite flow (ADR-014, GDPR) on file.
 */
export async function getDoctorRoleEligibility(
  client: PoolClient,
  userId: string
): Promise<{ hasPractitioner: boolean; hasSignedAgreement: boolean }> {
  try {
    const { rows } = await client.query<{ has_practitioner: boolean; has_agreement: boolean }>(
      `SELECT EXISTS (
                SELECT 1 FROM users u JOIN practitioner p ON p.identity_id = u.identity_id
                 WHERE u.id = $1 AND p.status = 'active' AND p.data_consent_withdrawn_at IS NULL
              ) AS has_practitioner,
              EXISTS (
                SELECT 1 FROM file_attachment f
                 WHERE f.entity_type = 'user' AND f.entity_id = $1
                   AND f.metadata->>'document_type' = 'partner_agreement'
              ) AS has_agreement`,
      [userId]
    );
    return { hasPractitioner: rows[0]?.has_practitioner ?? false, hasSignedAgreement: rows[0]?.has_agreement ?? false };
  } catch (err) {
    throw new DatabaseError("getDoctorRoleEligibility", err);
  }
}
