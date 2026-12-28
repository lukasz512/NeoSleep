import { describe, it, expect } from "vitest";
import request from "supertest";
import { app } from "./server.js";
import { withTenant } from "./db.js";
import { insertPatient } from "./db/patient.js";
import { signPatientToken } from "./utils/jwt.js";
import { hashToken } from "./utils/hashToken.js";

const TENANT_SLUG = process.env.DEFAULT_TENANT_SLUG ?? "test";

async function seedPatient(): Promise<{ id: string; token: string }> {
  const p = await withTenant(TENANT_SLUG, (client) =>
    insertPatient(client, { first_name: "Pat", last_name: `Task-${Date.now()}-${Math.random().toString(36).slice(2, 6)}` }),
  );
  return { id: p.id, token: signPatientToken({ id: p.id, tenant: TENANT_SLUG, token_version: 0 }) };
}
const auth = (token: string) => ({ Authorization: `Bearer ${token}` });

describe("patient tasks (NEO-347)", () => {
  it("@NEO-347 AC1 lists what the patient can still complete, and nothing for an unauthenticated caller", async () => {
    const a = await seedPatient();
    const res = await request(app).get("/api/v1/patient-app/tasks").set(auth(a.token));
    expect(res.status).toBe(200);
    const keys = res.body.items.map((t: { key: string }) => t.key);
    expect(keys).toContain("medicalHistory");
    expect(keys).toContain("stopBang");
    expect(res.body.items.every((t: { kind: string }) => t.kind === "form" || t.kind === "consent")).toBe(true);
    expect((await request(app).get("/api/v1/patient-app/tasks")).status).toBe(401);
  });

  it("@NEO-347 AC2 starting a task issues a link that opens the clinic questionnaire for that patient only", async () => {
    const a = await seedPatient();
    const start = await request(app).post("/api/v1/patient-app/tasks/start").send({ keys: ["stopBang"] }).set(auth(a.token));
    expect(start.status).toBe(200);
    expect(typeof start.body.token).toBe("string");
    const row = await withTenant(TENANT_SLUG, async (client) =>
      (await client.query("SELECT patient_id, items, created_by FROM questionnaire_request WHERE token_hash = $1", [hashToken(start.body.token)])).rows[0],
    );
    expect(row.patient_id).toBe(a.id);
    expect(row.items).toEqual(["stopBang"]);
    expect(row.created_by).toBeNull();
    const lookup = await request(app).post("/api/v1/public/questionnaire/lookup").send({ token: start.body.token });
    expect(lookup.status).toBe(200);
    // an unknown key is not startable
    const bad = await request(app).post("/api/v1/patient-app/tasks/start").send({ keys: ["nope"] }).set(auth(a.token));
    expect(bad.status).toBe(400);
  });
});
