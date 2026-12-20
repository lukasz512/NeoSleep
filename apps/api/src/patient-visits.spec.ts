import { describe, it, expect } from "vitest";
import request from "supertest";
import { app } from "./server.js";
import { withTenant } from "./db.js";
import { insertPatient } from "./db/patient.js";
import { signPatientToken } from "./utils/jwt.js";

const TENANT_SLUG = process.env.DEFAULT_TENANT_SLUG ?? "test";

async function seedPatient(first = "Pat"): Promise<{ id: string; token: string }> {
  const id = await withTenant(TENANT_SLUG, async (client) => {
    const p = await insertPatient(client, { first_name: first, last_name: `Visit-${Date.now()}-${Math.random().toString(36).slice(2, 6)}` });
    return p.id;
  });
  return { id, token: signPatientToken({ id, tenant: TENANT_SLUG, token_version: 0 }) };
}

async function seedAppointment(patientId: string): Promise<string> {
  return withTenant(TENANT_SLUG, async (client) => {
    const doc = await client.query<{ id: string }>(
      `INSERT INTO identities (first_name, last_name) VALUES ('Lorena', 'Doc') RETURNING id`,
    );
    const prac = await client.query<{ id: string }>(`INSERT INTO practitioner (identity_id) VALUES ($1) RETURNING id`, [doc.rows[0]!.id]);
    const user = await client.query<{ id: string }>(`SELECT id FROM users LIMIT 1`);
    let userId = user.rows[0]?.id;
    if (!userId) {
      const ident = await client.query<{ id: string }>(`INSERT INTO identities (first_name, last_name) VALUES ('Staff','U') RETURNING id`);
      const u = await client.query<{ id: string }>(
        `INSERT INTO users (identity_id) VALUES ($1) RETURNING id`,
        [ident.rows[0]!.id],
      );
      userId = u.rows[0]!.id;
    }
    const a = await client.query<{ id: string }>(
      `INSERT INTO appointment (patient_id, practitioner_id, created_by_user_id, start_at, end_at)
       VALUES ($1, $2, $3, now() + interval '3 days', now() + interval '3 days 1 hour') RETURNING id`,
      [patientId, prac.rows[0]!.id, userId],
    );
    return a.rows[0]!.id;
  });
}

const auth = (token: string) => ({ Authorization: `Bearer ${token}` });
const future = (days: number) => new Date(Date.now() + days * 86_400_000).toISOString();

describe("patient visits and requests (NEO-336)", () => {
  it("@NEO-336 AC1 me carries the first name and appointments are only the caller's own", async () => {
    const a = await seedPatient("Ana");
    const b = await seedPatient("Beto");
    const apptA = await seedAppointment(a.id);
    await seedAppointment(b.id);
    const me = await request(app).get("/api/v1/patient-app/me").set(auth(a.token));
    expect(me.status).toBe(200);
    expect(me.body.first_name).toBe("Ana");
    const list = await request(app).get("/api/v1/patient-app/appointments").set(auth(a.token));
    expect(list.status).toBe(200);
    expect(list.body.map((r: { id: string }) => r.id)).toEqual([apptA]);
    expect(list.body[0].doctor_name).toBe("Lorena Doc");
  });

  it("@NEO-336 AC2 a request takes 1 to 3 future times; none, four, past or malformed are refused", async () => {
    const a = await seedPatient();
    const post = (slots: unknown) => request(app).post("/api/v1/patient-app/appointment-requests").set(auth(a.token)).send({ slots });
    expect((await post([])).status).toBe(400);
    expect((await post([future(1), future(2), future(3), future(4)])).status).toBe(400);
    expect((await post([future(-1)])).status).toBe(400);
    expect((await post(["not a date"])).status).toBe(400);
    const ok = await post([future(1), future(2), future(3)]);
    expect(ok.status).toBe(201);
    expect(ok.body.status).toBe("pending");
    expect(ok.body.preferred_slots).toHaveLength(3);
  });

  it("@NEO-336 AC3 a second pending request is a 409 until the first is cancelled", async () => {
    const a = await seedPatient();
    const post = () => request(app).post("/api/v1/patient-app/appointment-requests").set(auth(a.token)).send({ slots: [future(2)] });
    const first = await post();
    expect(first.status).toBe(201);
    expect((await post()).status).toBe(409);
    const cancelled = await request(app).post(`/api/v1/patient-app/appointment-requests/${first.body.id}/cancel`).set(auth(a.token));
    expect(cancelled.status).toBe(200);
    expect(cancelled.body.status).toBe("cancelled");
    expect((await post()).status).toBe(201);
  });

  it("@NEO-336 AC4 another patient's requests are not listed and cannot be cancelled", async () => {
    const a = await seedPatient();
    const b = await seedPatient();
    const made = await request(app).post("/api/v1/patient-app/appointment-requests").set(auth(a.token)).send({ slots: [future(2)] });
    const listB = await request(app).get("/api/v1/patient-app/appointment-requests").set(auth(b.token));
    expect(listB.body).toEqual([]);
    const steal = await request(app).post(`/api/v1/patient-app/appointment-requests/${made.body.id}/cancel`).set(auth(b.token));
    expect(steal.status).toBe(404);
    const listA = await request(app).get("/api/v1/patient-app/appointment-requests").set(auth(a.token));
    expect(listA.body[0].status).toBe("pending");
  });
});
