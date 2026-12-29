import { describe, it, expect } from "vitest";
import request from "supertest";
import { app } from "./server.js";
import { withTenant } from "./db.js";
import { insertPatient } from "./db/patient.js";
import { signPatientToken } from "./utils/jwt.js";

const TENANT_SLUG = process.env.DEFAULT_TENANT_SLUG ?? "test";

async function seedPatient(): Promise<{ id: string; token: string }> {
  const p = await withTenant(TENANT_SLUG, (client) =>
    insertPatient(client, { first_name: "Pat", last_name: `Night-${Date.now()}-${Math.random().toString(36).slice(2, 6)}` }),
  );
  return { id: p.id, token: signPatientToken({ id: p.id, tenant: TENANT_SLUG, token_version: 0 }) };
}
const auth = (token: string) => ({ Authorization: `Bearer ${token}` });
const isoDaysAgo = (n: number): string => new Date(Date.now() - n * 86_400_000).toISOString().slice(0, 10);
const night = (over: Record<string, unknown> = {}) => ({
  date: isoDaysAgo(1),
  calm_pct: 80,
  hours_slept: 7.5,
  device_worn: true,
  sleepiness: 2,
  jaw_pain: false,
  ...over,
});

describe("patient nights (NEO-348)", () => {
  it("@NEO-348 AC1 saves a night and lists only the signed-in patient's nights, newest first", async () => {
    const a = await seedPatient();
    const b = await seedPatient();
    expect((await request(app).post("/api/v1/patient-app/nights").send(night({ date: isoDaysAgo(2) })).set(auth(a.token))).status).toBe(201);
    expect((await request(app).post("/api/v1/patient-app/nights").send(night({ date: isoDaysAgo(1), calm_pct: 90 })).set(auth(a.token))).status).toBe(201);
    expect((await request(app).post("/api/v1/patient-app/nights").send(night()).set(auth(b.token))).status).toBe(201);
    const res = await request(app).get("/api/v1/patient-app/nights").set(auth(a.token));
    expect(res.status).toBe(200);
    expect(res.body.items.map((n: { date: string }) => n.date)).toEqual([isoDaysAgo(1), isoDaysAgo(2)]);
    expect(res.body.items[0]).toMatchObject({ calm_pct: 90, hours_slept: 7.5, device_worn: true, sleepiness: 2, jaw_pain: false });
    expect((await request(app).get("/api/v1/patient-app/nights")).status).toBe(401);
  });

  it("@NEO-348 AC2 rejects out-of-range values and keeps one row per date", async () => {
    const a = await seedPatient();
    const bad: Record<string, unknown>[] = [
      { calm_pct: 101 },
      { calm_pct: -1 },
      { hours_slept: 17 },
      { sleepiness: 0 },
      { sleepiness: 6 },
      { date: "not-a-date" },
      { date: isoDaysAgo(-3) },
      { device_worn: "yes" },
    ];
    for (const over of bad) {
      const r = await request(app).post("/api/v1/patient-app/nights").send(night(over)).set(auth(a.token));
      expect(r.status, JSON.stringify(over)).toBe(400);
    }
    await request(app).post("/api/v1/patient-app/nights").send(night({ calm_pct: 50 })).set(auth(a.token));
    await request(app).post("/api/v1/patient-app/nights").send(night({ calm_pct: 70 })).set(auth(a.token));
    const res = await request(app).get("/api/v1/patient-app/nights").set(auth(a.token));
    expect(res.body.items).toHaveLength(1);
    expect(res.body.items[0].calm_pct).toBe(70);
  });
});
