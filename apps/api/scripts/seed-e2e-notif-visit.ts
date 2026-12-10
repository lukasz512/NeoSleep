/**
 * CORE-437: one open "patient hasn't confirmed" bell row for the e2e admin, on a patient and doctor of
 * their own (argv[2] makes the email unique). Every run of notification-resolved.spec.ts calls this,
 * because the spec cancels its visit and the flake hunt runs many copies in parallel on one
 * database: a shared visit would be cancelled under the other copies. Local databases only.
 * The last line printed is `E2E_NOTIF {"appointmentId": "..."}`.
 */
import { withTenant } from "../src/db.js";
import { insertPractitioner } from "../src/db/practitioner.js";
import { insertPatient } from "../src/db/patient.js";
import { insertAppointment, getTenantDefaultTimezone } from "../src/db/appointment.js";
import { notify } from "../src/notifications/notify.js";
import { assertLocalDatabase } from "./e2e-seed-guard.js";

const E2E_ADMIN_EMAIL = "e2e-admin@neosleepcare.com";

async function seed(tag: string): Promise<string> {
  assertLocalDatabase(process.env.DATABASE_URL);
  const slug = process.env.DEFAULT_TENANT_SLUG ?? "neosleep";
  return withTenant(slug, async (client) => {
    // A doctor per run too: one doctor cannot hold two visits at the same time.
    const doctor = await insertPractitioner(client, { first_name: "Eva", last_name: "E2E Notif Doctor", email: `e2e-notif-doctor-${tag}@neosleepcare.com`, status: "active" });
    const admin = await client.query<{ id: string; identity_id: string }>(
      `SELECT u.id, u.identity_id FROM users u JOIN identities i ON i.id = u.identity_id WHERE i.email = $1`,
      [E2E_ADMIN_EMAIL],
    );
    if (!admin.rows[0]) throw new Error("run seed:e2e-user first (global-setup does)");
    const patient = await insertPatient(client, {
      first_name: "Nora",
      last_name: "E2E Notif",
      email: `e2e-notif-${tag}@neosleepcare.com`,
      practitioner_id: doctor.id,
      gender: "male",
      date_of_birth: "1980-05-01",
      phone: "+52 55 0000 0000",
    });
    const start = new Date(Date.now() + 2 * 24 * 3600_000);
    const appointment = await insertAppointment(client, {
      patient_id: patient.id,
      practitioner_id: doctor.id,
      organization_id: null,
      territory_id: null,
      created_by_user_id: admin.rows[0].id,
      start_at: start.toISOString(),
      end_at: new Date(start.getTime() + 3600_000).toISOString(),
      timezone: await getTenantDefaultTimezone(client),
    });
    await notify(client, {
      type: "appointment_patient_unconfirmed",
      recipients: [admin.rows[0].identity_id],
      entityId: appointment.id,
      link: { appointmentId: appointment.id },
    });
    return appointment.id;
  });
}

const tag = (process.argv[2] ?? "").replace(/[^a-z0-9-]/gi, "").toLowerCase();
if (!tag) throw new Error("usage: seed-e2e-notif-visit <tag>");
seed(tag)
  .then((appointmentId) => {
    console.log(`E2E_NOTIF ${JSON.stringify({ appointmentId })}`);
    process.exit(0);
  })
  .catch((err) => {
    console.error("[seed-e2e-notif-visit] failed:", err);
    process.exit(1);
  });
