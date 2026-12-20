import { describe, it, expect } from "vitest";
import request from "supertest";
import bcrypt from "bcrypt";
import { app } from "./server.js";
import { withTenant, insertStaffUser, insertPatient, insertPractitioner } from "./db.js";
import { signAuthToken, signPatientToken } from "./utils/jwt.js";

/** NEO-338: the clinic answers a patient's visit request (real Express stack, real Postgres). */
const TENANT_SLUG = process.env.DEFAULT_TENANT_SLUG ?? "test";
const sfx = () => `${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;
let n = 0;
function slot(): string {
  n += 3;
  return new Date(Date.UTC(2032, 0, 1, 8, 0, 0) + n * 3_600_000 + Math.floor(Math.random() * 1000) * 86_400_000).toISOString();
}

async function doctor(): Promise<{ practitionerId: string; auth: string }> {
  return withTenant(TENANT_SLUG, async (client) => {
    const email = `qa-req-doc-${sfx()}@neosleepcare.com`;
    const prac = await insertPractitioner(client, { first_name: "Doc", last_name: `Req-${sfx()}`, email });
    const hash = await bcrypt.hash("irrelevant-not-logged-in-with", 4);
    const user = await insertStaffUser(client, email, "Doc", "Req", "doctor", hash, false);
    return { practitionerId: prac.id, auth: `Bearer ${signAuthToken({ id: user!.id, email, role: "doctor", token_version: 0 })}` };
  });
}
async function admin(): Promise<string> {
  return withTenant(TENANT_SLUG, async (client) => {
    const email = `qa-req-admin-${sfx()}@neosleepcare.com`;
    const hash = await bcrypt.hash("irrelevant-not-logged-in-with", 4);
    const user = await insertStaffUser(client, email, "Ad", "Min", "admin", hash, false);
    return `Bearer ${signAuthToken({ id: user!.id, email, role: "admin", token_version: 0 })}`;
  });
}
async function patientOf(practitionerId: string): Promise<{ id: string; token: string }> {
  const id = await withTenant(TENANT_SLUG, async (client) => (await insertPatient(client, { first_name: "Req", last_name: `P-${sfx()}`, practitioner_id: practitionerId })).id);
  return { id, token: signPatientToken({ id, tenant: TENANT_SLUG, token_version: 0 }) };
}
const pAuth = (t: string) => ({ Authorization: `Bearer ${t}` });

async function ask(token: string, slots: string[]) {
  const r = await request(app).post("/api/v1/patient-app/appointment-requests").set(pAuth(token)).send({ slots });
  expect(r.status).toBe(201);
  return r.body as { id: string };
}

describe("staff answers visit requests", () => {
  it("@NEO-338 AC1 a doctor lists pending requests of own patients only", async () => {
    const mine = await doctor();
    const other = await doctor();
    const p = await patientOf(mine.practitionerId);
    const q = await patientOf(other.practitionerId);
    const r1 = await ask(p.token, [slot()]);
    const r2 = await ask(q.token, [slot()]);
    const list = await request(app).get("/api/v1/appointment-requests?status=pending").set("Authorization", mine.auth);
    expect(list.status).toBe(200);
    const ids = (list.body as { id: string }[]).map((x) => x.id);
    expect(ids).toContain(r1.id);
    expect(ids).not.toContain(r2.id);
  });

  it("@NEO-338 AC2 confirming a preferred time books the visit and the patient sees it", async () => {
    const d = await doctor();
    const p = await patientOf(d.practitionerId);
    const chosen = slot();
    const r = await ask(p.token, [slot(), chosen]);
    const res = await request(app).post(`/api/v1/appointment-requests/${r.id}/confirm`).set("Authorization", d.auth).send({ start_at: chosen });
    expect(res.status).toBe(200);
    expect(res.body.status).toBe("confirmed");
    const visits = await request(app).get("/api/v1/patient-app/appointments").set(pAuth(p.token));
    const starts = (visits.body as { start_at: string }[]).map((v) => new Date(v.start_at).getTime());
    expect(starts).toContain(new Date(chosen).getTime());
    const reqs = await request(app).get("/api/v1/patient-app/appointment-requests").set(pAuth(p.token));
    expect((reqs.body as { id: string; status: string }[]).find((x) => x.id === r.id)?.status).toBe("confirmed");
  });

  it("@NEO-338 AC3 a time that was not offered is 400 and an answered request is 409", async () => {
    const d = await doctor();
    const p = await patientOf(d.practitionerId);
    const offered = slot();
    const r = await ask(p.token, [offered]);
    const bad = await request(app).post(`/api/v1/appointment-requests/${r.id}/confirm`).set("Authorization", d.auth).send({ start_at: slot() });
    expect(bad.status).toBe(400);
    const ok = await request(app).post(`/api/v1/appointment-requests/${r.id}/confirm`).set("Authorization", d.auth).send({ start_at: offered });
    expect(ok.status).toBe(200);
    const again = await request(app).post(`/api/v1/appointment-requests/${r.id}/confirm`).set("Authorization", d.auth).send({ start_at: offered });
    expect(again.status).toBe(409);
  });

  it("@NEO-338 AC4 declining closes the request and the patient can ask again", async () => {
    const a = await admin();
    const d = await doctor();
    const p = await patientOf(d.practitionerId);
    const r = await ask(p.token, [slot()]);
    const res = await request(app).post(`/api/v1/appointment-requests/${r.id}/decline`).set("Authorization", a);
    expect(res.status).toBe(200);
    const reqs = await request(app).get("/api/v1/patient-app/appointment-requests").set(pAuth(p.token));
    expect((reqs.body as { id: string; status: string }[]).find((x) => x.id === r.id)?.status).toBe("declined");
    await ask(p.token, [slot()]);
  });

  it("@NEO-338 AC5 another doctor gets 404 on confirm and decline", async () => {
    const mine = await doctor();
    const other = await doctor();
    const p = await patientOf(mine.practitionerId);
    const offered = slot();
    const r = await ask(p.token, [offered]);
    const c = await request(app).post(`/api/v1/appointment-requests/${r.id}/confirm`).set("Authorization", other.auth).send({ start_at: offered });
    const x = await request(app).post(`/api/v1/appointment-requests/${r.id}/decline`).set("Authorization", other.auth);
    expect(c.status).toBe(404);
    expect(x.status).toBe(404);
  });

  it("401s without a staff token", async () => {
    expect((await request(app).get("/api/v1/appointment-requests")).status).toBe(401);
  });
});
