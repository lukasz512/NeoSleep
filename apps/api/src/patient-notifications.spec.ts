import { describe, it, expect } from "vitest";
import request from "supertest";
import { randomUUID } from "node:crypto";
import { app } from "./server.js";
import { withTenant } from "./db.js";
import { insertPatient } from "./db/patient.js";
import { insertNotification } from "./db/notification.js";
import { signPatientToken } from "./utils/jwt.js";

const TENANT_SLUG = process.env.DEFAULT_TENANT_SLUG ?? "test";

async function seedPatient(): Promise<{ id: string; identityId: string; token: string }> {
  const p = await withTenant(TENANT_SLUG, (client) =>
    insertPatient(client, { first_name: "Pat", last_name: `Notice-${Date.now()}-${Math.random().toString(36).slice(2, 6)}` }),
  );
  return { id: p.id, identityId: p.identity_id, token: signPatientToken({ id: p.id, tenant: TENANT_SLUG, token_version: 0 }) };
}

const notice = (identityId: string, title: string) =>
  withTenant(TENANT_SLUG, (client) => insertNotification(client, { identity_id: identityId, type: "system", title }));
const auth = (token: string) => ({ Authorization: `Bearer ${token}` });

describe("patient notifications (NEO-346)", () => {
  it("@NEO-346 AC1 lists only the caller's own notices, newest first, with the unread count", async () => {
    const a = await seedPatient();
    const b = await seedPatient();
    await notice(a.identityId, "First");
    await notice(a.identityId, "Second");
    await notice(b.identityId, "Not for A");
    const res = await request(app).get("/api/v1/patient-app/notifications").set(auth(a.token));
    expect(res.status).toBe(200);
    expect(res.body.items.map((n: { title: string }) => n.title)).toEqual(["Second", "First"]);
    expect(res.body.unread).toBe(2);
    expect((await request(app).get("/api/v1/patient-app/notifications")).status).toBe(401);
  });

  it("@NEO-346 AC2 marks an own notice read; a foreign or unknown id is 404 and changes nothing", async () => {
    const a = await seedPatient();
    const b = await seedPatient();
    const mine = await notice(a.identityId, "Mine");
    const theirs = await notice(b.identityId, "Theirs");
    const ok = await request(app).post(`/api/v1/patient-app/notifications/${mine.id}/read`).set(auth(a.token));
    expect(ok.status).toBe(200);
    expect(ok.body.read_at).not.toBeNull();
    expect((await request(app).post(`/api/v1/patient-app/notifications/${theirs.id}/read`).set(auth(a.token))).status).toBe(404);
    expect((await request(app).post(`/api/v1/patient-app/notifications/${randomUUID()}/read`).set(auth(a.token))).status).toBe(404);
    const stillUnread = await request(app).get("/api/v1/patient-app/notifications").set(auth(b.token));
    expect(stillUnread.body.unread).toBe(1);
    const mineAfter = await request(app).get("/api/v1/patient-app/notifications").set(auth(a.token));
    expect(mineAfter.body.unread).toBe(0);
  });
});
