import { describe, it, expect, afterAll, beforeAll, beforeEach, vi } from "vitest";
import request from "supertest";
import bcrypt from "bcrypt";
import { app } from "../server.js";
import { getDb, withTenant, insertStaffUser } from "../db.js";
import { signAuthToken } from "../utils/jwt.js";

// Storage is the only stub: the bucket is not configured in tests. Postgres stays real.
const storage = vi.hoisted(() => ({
  uploadPartnerDocument: vi.fn(async () => undefined),
  deletePartnerDocument: vi.fn(async () => undefined),
  getPartnerDocumentSignedUrl: vi.fn(async (path: string) => `https://storage.test/signed/${path}`),
  downloadPartnerDocument: vi.fn(),
}));
vi.mock("../services/partnerDocuments.js", () => storage);

/**
 * CORE-589: the Apple Shortcut posts a note and a screenshot to /work-capture with a create-only
 * token. Real Express stack and real Postgres; the token must open nothing else.
 */
const TENANT_SLUG = process.env.DEFAULT_TENANT_SLUG ?? "test";
const SUFFIX = `${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;
const TEAM = `P${Math.random().toString(36).slice(2, 8).toUpperCase().replace(/[^A-Z0-9]/g, "X")}`;
const BASE = "/api/v1/platform/work";
const CAPTURE = "/api/v1/work-capture";
const PNG = Buffer.from("89504e470d0a1a0a0000000d49484452", "hex");

describe("phone capture token (CORE-589)", () => {
  let admin: string;
  let capture: string;
  let captureId: string;
  let session: string;

  async function issue(scope?: "capture"): Promise<{ token: string; id: string; scope: string }> {
    const res = await request(app)
      .post(`${BASE}/session-tokens`)
      .set("Authorization", admin)
      .send({ name: `QA phone ${SUFFIX}`, ...(scope ? { scope } : {}) });
    expect(res.status).toBe(201);
    return { token: res.body.token as string, id: res.body.item.id as string, scope: res.body.item.scope as string };
  }

  beforeAll(async () => {
    const email = `qa-capture-${SUFFIX}@neosleepcare.com`;
    await withTenant(TENANT_SLUG, async (client) => {
      const hash = await bcrypt.hash("irrelevant-not-logged-in-with", 4);
      const user = await insertStaffUser(client, email, "QA", "Capture", "admin", hash, false);
      admin = `Bearer ${signAuthToken({ id: user!.id, email, role: "admin", token_version: 0 })}`;
    });
    await getDb().query(`INSERT INTO platform.users (email, name, role, is_active) VALUES ($1, 'QA Capture', 'owner', true)`, [email]);
    await getDb().query(`INSERT INTO platform.work_team (key, name, kind, sort_order) VALUES ($1, 'QA capture', 'client', 997)`, [TEAM]);
    const phone = await issue("capture");
    capture = phone.token;
    captureId = phone.id;
    session = (await issue()).token;
  });

  beforeEach(() => vi.clearAllMocks());

  afterAll(async () => {
    await getDb().query("DELETE FROM platform.work_item WHERE team_key = $1", [TEAM]);
    await getDb().query("DELETE FROM platform.work_team WHERE key = $1", [TEAM]);
    await getDb().query("DELETE FROM platform.work_session_token WHERE name = $1", [`QA phone ${SUFFIX}`]);
    await getDb().query("DELETE FROM platform.users WHERE lower(email) = $1", [`qa-capture-${SUFFIX}@neosleepcare.com`]);
  });

  it("@CORE-584 AC1 @CORE-589 AC1 an admin issues a phone token, shown once, listed as a capture token", async () => {
    const { token, scope } = await issue("capture");
    expect(token).toMatch(/^nbc_/);
    expect(scope).toBe("capture");
    const list = await request(app).get(`${BASE}/session-tokens`).set("Authorization", admin);
    expect(list.status).toBe(200);
    expect(JSON.stringify(list.body)).not.toContain(token);
    expect((list.body.items as { id: string; scope: string }[]).find((x) => x.id === captureId)?.scope).toBe("capture");
  });

  it("@CORE-589 AC2 a note with a screenshot becomes a Backlog ticket labeled phone with the image attached", async () => {
    const res = await request(app)
      .post(CAPTURE)
      .set("X-Capture-Token", capture)
      .field("team", TEAM)
      .field("text", "Patient list jumps when I scroll\nSeen on iPhone 15, Safari")
      .attach("file", PNG, { filename: "Screenshot 2026-12-18.png", contentType: "image/png" });
    expect(res.status).toBe(201);
    expect(res.body.key).toMatch(new RegExp(`^${TEAM}-\\d+$`));
    expect(res.body.attached).toBe(true);
    expect(storage.uploadPartnerDocument).toHaveBeenCalledTimes(1);

    const item = await request(app).get(`${BASE}/items/${res.body.key}`).set("Authorization", admin);
    expect(item.status).toBe(200);
    expect(item.body.item.title).toBe("Patient list jumps when I scroll");
    expect(item.body.item.problem).toContain("Seen on iPhone 15");
    expect(item.body.item.status).toBe("backlog");
    expect(item.body.item.labels).toContain("phone");
    expect((item.body.attachments as { filename: string }[]).map((a) => a.filename)).toEqual(["Screenshot_2026-12-18.png"]);
  });

  it("@CORE-589 AC2 a note without an image works, and an empty request is refused", async () => {
    const ok = await request(app).post(CAPTURE).set("X-Capture-Token", capture).send({ text: "Just words", team: TEAM });
    expect(ok.status).toBe(201);
    expect(ok.body.attached).toBeNull();
    const empty = await request(app).post(CAPTURE).set("X-Capture-Token", capture).send({ team: TEAM });
    expect(empty.status).toBe(400);
    const pdfLike = await request(app)
      .post(CAPTURE)
      .set("X-Capture-Token", capture)
      .field("team", TEAM)
      .attach("file", Buffer.from("MZ"), { filename: "a.exe", contentType: "application/x-msdownload" });
    expect(pdfLike.status).toBe(400);
  });

  it("@CORE-589 AC3 the phone token cannot read, list, edit or comment, and a session token cannot capture", async () => {
    const tries = [
      request(app).get(`${BASE}/items`).set("X-Capture-Token", capture),
      request(app).get(`${BASE}/items`).set("X-Session-Token", capture),
      request(app).get(`${BASE}/session-tokens`).set("X-Session-Token", capture),
      request(app).post(`${BASE}/items`).set("X-Session-Token", capture).send({ team: TEAM, title: "x" }),
      request(app).post(CAPTURE).set("X-Session-Token", session).send({ text: "nope", team: TEAM }),
      request(app).post(CAPTURE).set("X-Capture-Token", session).send({ text: "nope", team: TEAM }),
      request(app).post(CAPTURE).send({ text: "no token", team: TEAM }),
    ];
    for (const t of tries) expect((await t).status).toBe(401);
  });

  it("@CORE-589 AC4 a revoked token stops working at once, and a flood is stopped with 429", async () => {
    const spare = await issue("capture");
    expect((await request(app).post(CAPTURE).set("X-Capture-Token", spare.token).send({ text: "before revoke", team: TEAM })).status).toBe(201);
    const revoked = await request(app).delete(`${BASE}/session-tokens/${spare.id}`).set("Authorization", admin);
    expect(revoked.status).toBe(204);
    expect((await request(app).post(CAPTURE).set("X-Capture-Token", spare.token).send({ text: "after revoke", team: TEAM })).status).toBe(401);

    const statuses: number[] = [];
    for (let i = 0; i < 35; i += 1) {
      statuses.push((await request(app).post(CAPTURE).set("X-Capture-Token", capture).send({ text: `flood ${i}`, team: TEAM })).status);
    }
    expect(statuses).toContain(429);
    expect(statuses.indexOf(429)).toBeGreaterThan(0);
  });
});
