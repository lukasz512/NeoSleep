import { describe, it, expect } from "vitest";
import request from "supertest";
import { app } from "./server.js";
import { withTenant } from "./db.js";
import { insertPatient } from "./db/patient.js";
import { signAuthToken, signPatientToken } from "./utils/jwt.js";

const TENANT_SLUG = process.env.DEFAULT_TENANT_SLUG ?? "test";

async function createPatient(): Promise<{ id: string; identity_id: string }> {
  return withTenant(TENANT_SLUG, async (client) => {
    const p = await insertPatient(client, {
      first_name: "Pat",
      last_name: `Aud-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
    });
    return { id: p.id, identity_id: p.identity_id };
  });
}

function staffToken(): string {
  return signAuthToken({
    id: "00000000-0000-0000-0000-000000000001",
    email: "staff@example.com",
    role: "rep",
    token_version: 0,
  });
}

describe("patient JWT audience (ADR-030 rule 1)", () => {
  it("@NEO-293 AC1 a patient token on a staff route is 403", async () => {
    const p = await createPatient();
    const token = signPatientToken({ id: p.id, tenant: TENANT_SLUG, token_version: 0 });
    const res = await request(app).get("/api/v1/notification").set("Authorization", `Bearer ${token}`);
    expect(res.status).toBe(403);
  });

  it("@NEO-293 AC2 a staff token on a patient route is 403", async () => {
    const res = await request(app).get("/api/v1/patient-app/me").set("Authorization", `Bearer ${staffToken()}`);
    expect(res.status).toBe(403);
  });

  it("@NEO-293 AC2 no token on a patient route is 401", async () => {
    const res = await request(app).get("/api/v1/patient-app/me");
    expect(res.status).toBe(401);
  });

  it("@NEO-293 AC3 a stale token_version is 401", async () => {
    const p = await createPatient();
    const token = signPatientToken({ id: p.id, tenant: TENANT_SLUG, token_version: 0 });
    await withTenant(TENANT_SLUG, (client) =>
      client.query(`UPDATE patient SET token_version = token_version + 1 WHERE id = $1`, [p.id]),
    );
    const res = await request(app).get("/api/v1/patient-app/me").set("Authorization", `Bearer ${token}`);
    expect(res.status).toBe(401);
  });

  it("@NEO-293 AC4 a valid patient token gets its own identity back", async () => {
    const p = await createPatient();
    const token = signPatientToken({ id: p.id, tenant: TENANT_SLUG, token_version: 0 });
    const res = await request(app).get("/api/v1/patient-app/me").set("Authorization", `Bearer ${token}`);
    expect(res.status).toBe(200);
    expect(res.body).toMatchObject({ id: p.id, identity_id: p.identity_id });
    expect(Object.keys(res.body).sort()).toEqual(["first_name", "id", "identity_id"]);
  });
});
