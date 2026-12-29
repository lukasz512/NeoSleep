/**
 * Seeds the staff users and records the PWA's Playwright E2E suite (apps/pwa/e2e/)
 * works with — run by apps/pwa/e2e/global-setup.ts, which passes a fresh random
 * E2E_USER_PASSWORD each run. Local databases only (CORE-180, see
 * e2e-seed-guard.ts).
 *
 * - e2e-auth@ (rep): the auth specs.
 * - e2e-admin@ (admin) + one doctor + one patient on that doctor's care team:
 *   the real-backend flow specs (CORE-181 data-flow.spec.ts) book visits on them.
 *
 * Idempotent: users and records are created once (found again by email), and
 * the password hash is reset on every run so a new random password works
 * against a reused DB. The last line printed is `E2E_SEED {json}` with the ids
 * global-setup hands to the tests.
 */
import bcrypt from "bcrypt";
import type { PoolClient } from "pg";
import { withTenant, insertStaffUser } from "../src/db.js";
import { insertPractitioner } from "../src/db/practitioner.js";
import { insertPatient } from "../src/db/patient.js";
import { insertPatientInvite } from "../src/db/patientInvite.js";
import { generateToken } from "../src/utils/generateToken.js";
import { hashToken } from "../src/utils/hashToken.js";
import { ensurePartnerDocumentsReady } from "../src/testing/partnerDocumentsFixture.js";
import { assertLocalDatabase, requireE2EPassword } from "./e2e-seed-guard.js";

export const E2E_USER_EMAIL = "e2e-auth@neosleepcare.com";
export const E2E_ADMIN_EMAIL = "e2e-admin@neosleepcare.com";
const E2E_PENDING_EMAIL = "e2e-pending@neosleepcare.com";
const E2E_DOCTOR_EMAIL = "e2e-doctor@neosleepcare.com";
const E2E_INVITEE_EMAIL = "e2e-invitee@neosleepcare.com";
const PATIENT_INVITES = 20;
const E2E_PATIENT_EMAIL = "e2e-patient@neosleepcare.com";
/** Synthetic values for the fields the patient edit form requires. */
const PATIENT_REQUIRED = { gender: "male", date_of_birth: "1980-05-01", phone: "+52 55 0000 0000" };

async function idByEmail(client: PoolClient, table: "practitioner" | "patient", email: string): Promise<string | null> {
  const res = await client.query<{ id: string }>(
    `SELECT t.id FROM ${table} t JOIN identities i ON i.id = t.identity_id WHERE lower(i.email) = $1 LIMIT 1`,
    [email],
  );
  return res.rows[0]?.id ?? null;
}

async function seed(): Promise<void> {
  assertLocalDatabase(process.env.DATABASE_URL);
  const password = requireE2EPassword(process.env.E2E_USER_PASSWORD);
  const slug = process.env.DEFAULT_TENANT_SLUG ?? "neosleep";
  const hash = await bcrypt.hash(password, 4);
  const ids = await withTenant(slug, async (client) => {
    await insertStaffUser(client, E2E_USER_EMAIL, "E2E", "Auth", "rep", hash, false);
    await insertStaffUser(client, E2E_ADMIN_EMAIL, "E2E", "Admin", "admin", hash, false);
    await insertStaffUser(client, E2E_PENDING_EMAIL, "E2E", "Pending", "rep", hash, true);
    await client.query(
      `UPDATE users SET password_hash = $1, updated_at = now()
       FROM identities WHERE users.identity_id = identities.id AND identities.email = ANY($2)`,
      [hash, [E2E_USER_EMAIL, E2E_ADMIN_EMAIL, E2E_PENDING_EMAIL]],
    );
    // CORE-329: the work board is platform staff only; the e2e admin opens it to check the AC map.
    await client.query(
      `INSERT INTO platform.users (email, name, role, is_active)
       SELECT $1, 'E2E Admin', 'admin', true
        WHERE NOT EXISTS (SELECT 1 FROM platform.users WHERE lower(email) = lower($1))`,
      [E2E_ADMIN_EMAIL],
    );
    await client.query(
      `UPDATE platform.users SET is_active = true, role = 'admin' WHERE lower(email) = lower($1)`,
      [E2E_ADMIN_EMAIL],
    );
    const practitionerId =
      (await idByEmail(client, "practitioner", E2E_DOCTOR_EMAIL)) ??
      (await insertPractitioner(client, { first_name: "Eva", last_name: "E2E Doctor", email: E2E_DOCTOR_EMAIL, status: "active" })).id;
    // NEO-273: a doctor still to be invited; each run starts with an empty send log and no cooldown.
    const inviteeId =
      (await idByEmail(client, "practitioner", E2E_INVITEE_EMAIL)) ??
      (await insertPractitioner(client, { first_name: "Ivan", last_name: "E2E Invitee", email: E2E_INVITEE_EMAIL, status: "pending_approval", country_code: "MX" })).id;
    await client.query(`UPDATE practitioner SET status = 'pending_approval' WHERE id = $1`, [inviteeId]);
    // Activation needs a PL/MX jurisdiction and approved partner documents (created only if none exist).
    await client.query(
      `UPDATE identities SET country_code = 'MX' FROM practitioner WHERE practitioner.identity_id = identities.id AND practitioner.id = $1`,
      [inviteeId],
    );
    const adminUser = await client.query<{ id: string }>(
      `SELECT users.id FROM users JOIN identities ON identities.id = users.identity_id WHERE identities.email = $1`,
      [E2E_ADMIN_EMAIL],
    );
    await ensurePartnerDocumentsReady(client, adminUser.rows[0].id);
    await client.query(`DELETE FROM email_send WHERE recipient_type = 'practitioner' AND recipient_id = $1`, [inviteeId]);
    const patientId =
      (await idByEmail(client, "patient", E2E_PATIENT_EMAIL)) ??
      (await insertPatient(client, { first_name: "Pablo", last_name: "E2E Patient", email: E2E_PATIENT_EMAIL, practitioner_id: practitionerId, ...PATIENT_REQUIRED })).id;
    // The edit form requires these; a record seeded before they were set gets them now.
    await client.query(
      `UPDATE identities SET gender = $2, date_of_birth = $3, phone = $4 FROM patient WHERE patient.identity_id = identities.id AND patient.id = $1`,
      [patientId, PATIENT_REQUIRED.gender, PATIENT_REQUIRED.date_of_birth, PATIENT_REQUIRED.phone],
    );
    // A reused local DB: earlier runs' visits are cancelled so the card starts with nothing booked.
    await client.query(`UPDATE appointment SET status = 'cancelled', updated_at = now() WHERE patient_id = $1 AND status = 'scheduled'`, [patientId]);
    // NEO-335/336: the patient app's e2e signs in through single-use invite links (a code is stored hashed and cannot
    // be read). One patient per browser project, because the projects run in parallel and a patient may hold only one
    // pending visit request; a reused DB starts without pending requests or open invites.
    const patientInvites: Record<string, string[]> = {};
    for (const browser of ["chromium", "firefox", "webkit"]) {
      const email = `e2e-patient-${browser}@neosleepcare.com`;
      const id =
        (await idByEmail(client, "patient", email)) ??
        (await insertPatient(client, { first_name: "Pablo", last_name: `E2E ${browser}`, email, practitioner_id: practitionerId, ...PATIENT_REQUIRED })).id;
      await client.query(`UPDATE appointment_request SET status = 'cancelled', updated_at = now() WHERE patient_id = $1 AND status = 'pending'`, [id]);
      await client.query(`UPDATE patient_invite SET cancelled_at = now() WHERE patient_id = $1 AND used_at IS NULL AND cancelled_at IS NULL`, [id]);
      // NEO-337: one of each owned record, so the Mas tab has something to show (idempotent: only when none exists).
      await client.query(
        `INSERT INTO consent (entity_type, entity_id, legal_basis, jurisdiction, purpose, granted_at) SELECT 'patient', $1, 'consent', 'MX', 'E2E treatment consent', now() WHERE NOT EXISTS (SELECT 1 FROM consent WHERE entity_type = 'patient' AND entity_id = $1)`,
        [id],
      );
      await client.query(
        `INSERT INTO file_attachment (entity_type, entity_id, url, filename, mime_type) SELECT 'patient', $1, 'e2e://report.pdf', 'e2e-report.pdf', 'application/pdf' WHERE NOT EXISTS (SELECT 1 FROM file_attachment WHERE entity_type = 'patient' AND entity_id = $1)`,
        [id],
      );
      await client.query(
        `INSERT INTO sleep_study (patient_id) SELECT $1 WHERE NOT EXISTS (SELECT 1 FROM sleep_study WHERE patient_id = $1)`,
        [id],
      );
      // NEO-346: one unread notice per run, so the Avisos tab and its badge have something to show.
      await client.query(`DELETE FROM notification WHERE identity_id = (SELECT identity_id FROM patient WHERE id = $1) AND title = 'E2E notice'`, [id]);
      await client.query(
        `INSERT INTO notification (identity_id, type, title, body) SELECT identity_id, 'system', 'E2E notice', 'Your visit is confirmed.' FROM patient WHERE id = $1`,
        [id],
      );
      patientInvites[browser] = [];
      for (let i = 0; i < PATIENT_INVITES; i++) {
        const token = generateToken();
        await insertPatientInvite(client, {
          patientId: id,
          tokenHash: hashToken(token),
          expiresAt: new Date(Date.now() + 24 * 60 * 60 * 1000),
          sentToMasked: "e2e",
          createdBy: adminUser.rows[0].id,
        });
        patientInvites[browser].push(token);
      }
    }
    return { practitionerId, patientId, inviteeId, patientInvites };
  });
  console.log(`E2E_SEED ${JSON.stringify(ids)}`);
}

seed()
  .then(() => process.exit(0))
  .catch((err) => {
    console.error("[seed-e2e-user] failed:", err);
    process.exit(1);
  });
