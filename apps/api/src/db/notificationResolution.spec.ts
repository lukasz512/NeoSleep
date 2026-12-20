import { describe, it, expect } from "vitest";
import bcrypt from "bcrypt";
import { withTenant, insertStaffUser } from "../db.js";
import { insertNotification, getNotificationsPaginated } from "./notification.js";

const TENANT_SLUG = process.env.DEFAULT_TENANT_SLUG ?? "neosleep";

describe("notification list: live visit state", () => {
  it("@CORE-437 AC2 reads the visit's status and the patient's answer next to the row", async () => {
    await withTenant(TENANT_SLUG, async (client) => {
      const hash = await bcrypt.hash("irrelevant-not-logged-in-with", 4);
      const email = `qa-notification-${Date.now()}-${Math.random().toString(36).slice(2, 8)}@neosleepcare.com`;
      const user = await insertStaffUser(client, email, "QA", "Pilot", "admin", hash, false);
      const one = async <T>(sql: string, params: unknown[]): Promise<T> => (await client.query(sql, params)).rows[0] as T;
      const docIdentity = await one<{ id: string }>(`INSERT INTO identities (first_name, last_name) VALUES ('Ana', 'Torres') RETURNING id`, []);
      const doc = await one<{ id: string }>(`INSERT INTO practitioner (identity_id) VALUES ($1) RETURNING id`, [docIdentity.id]);
      const patIdentity = await one<{ id: string }>(`INSERT INTO identities (first_name, last_name) VALUES ('Mariana', 'Ruiz') RETURNING id`, []);
      const patient = await one<{ id: string }>(`INSERT INTO patient (identity_id, practitioner_id) VALUES ($1, $2) RETURNING id`, [patIdentity.id, doc.id]);
      const appt = await one<{ id: string }>(
        `INSERT INTO appointment (patient_id, practitioner_id, created_by_user_id, start_at, end_at, patient_response)
         VALUES ($1, $2, $3, now() + interval '1 day', now() + interval '1 day 30 min', 'confirmed') RETURNING id`,
        [patient.id, doc.id, user!.id],
      );
      await insertNotification(client, { identity_id: user!.identity_id, type: "appointment_patient_unconfirmed", title: "x", entity_type: "Appointment", entity_id: appt.id });

      const { rows } = await getNotificationsPaginated(client, user!.identity_id, "all", 1, 10);
      expect(rows[0]).toMatchObject({ subject_status: "scheduled", subject_response: "confirmed" });
    });
  });
});
