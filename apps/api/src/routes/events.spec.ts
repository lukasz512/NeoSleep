import { describe, it, expect, beforeAll, afterAll } from "vitest";
import request from "supertest";
import bcrypt from "bcrypt";
import { randomUUID } from "node:crypto";
import type { Request, Response } from "express";
import { app } from "../server.js";
import { getDb, withTenant, insertStaffUser } from "../db.js";
import { signAuthToken } from "../utils/jwt.js";
import { errorHandler } from "../middleware/errorHandler.js";
import { ValidationError } from "../errors.js";
import { recordEvent } from "../services/events.js";
import type { StaffRole } from "../db/users.js";

/**
 * CORE-776: platform.event, real Postgres and the real Express stack.
 * The table is append-only, so rows of these tests stay behind; every run uses its own request ids.
 */
const TENANT_SLUG = process.env.DEFAULT_TENANT_SLUG ?? "test";
const SUFFIX = `${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;

interface Account { id: string; email: string; auth: string }

async function account(role: StaffRole, label: string): Promise<Account> {
  return withTenant(TENANT_SLUG, async (client) => {
    const email = `qa-ev-${label}-${SUFFIX}@neosleepcare.com`;
    const hash = await bcrypt.hash("irrelevant-not-logged-in-with", 4);
    const user = await insertStaffUser(client, email, "QA", `Event ${label}`, role, hash, false);
    return { id: user!.id, email, auth: `Bearer ${signAuthToken({ id: user!.id, email, role, token_version: 0 })}` };
  });
}

/** Runs one request through errorHandler, as the Express stack does for a thrown error. */
function failWith(err: unknown, requestId: string, user?: { sub: string; role: string }): Promise<void> {
  const req = { requestId, startedAt: Date.now() - 25, hostname: `${TENANT_SLUG}.example.com`, method: "GET", path: "/api/v1/x", user } as unknown as Request;
  const res = { headersSent: false, status() { return this; }, json() { return this; } } as unknown as Response;
  errorHandler(err, req, res, () => undefined);
  return new Promise((r) => setTimeout(r, 300));
}

describe("platform.event (CORE-776)", () => {
  let staff: Account;
  let plain: Account;

  beforeAll(async () => {
    staff = await account("admin", "staff");
    plain = await account("admin", "plain");
    await getDb().query(`INSERT INTO platform.users (email, name, role, is_active) VALUES ($1, 'QA Platform', 'owner', true)`, [staff.email.toUpperCase()]);
  });

  afterAll(async () => {
    await getDb().query("DELETE FROM platform.users WHERE lower(email) LIKE $1", [`qa-ev-%-${SUFFIX}@%`]);
  });

  it("a 4xx and an unhandled 500 each write one row, and a repeat writes another @CORE-776 AC1", async () => {
    const rid = `ev-${randomUUID()}`;
    await failWith(new ValidationError("bad input"), rid, { sub: "u-1", role: "rep" });
    await failWith(new ValidationError("bad input"), rid, { sub: "u-1", role: "rep" });
    await failWith(new Error("boom"), rid);
    const { rows } = await getDb().query("SELECT * FROM platform.event WHERE request_id = $1 ORDER BY ts", [rid]);
    expect(rows).toHaveLength(3);
    expect(rows[0]).toMatchObject({ module: "api", type: "api.error", status: 400, actor_id: "u-1", actor_role: "rep", tenant_slug: TENANT_SLUG });
    expect(rows[0].duration_ms).toBeGreaterThanOrEqual(25);
    expect(rows[0].payload).toMatchObject({ method: "GET", path: "/api/v1/x" });
    expect(rows[2]).toMatchObject({ status: 500 });
  });

  it("secrets never reach the stored payload in plaintext @CORE-776 AC2", async () => {
    const rid = `ev-${randomUUID()}`;
    const jwt = "eyJhbGciOiJIUzI1NiJ9.eyJzdWIiOiIxIn0.c2lnbmF0dXJl";
    await recordEvent({
      module: "auth",
      type: "auth.login_failed",
      request_id: rid,
      payload: { password: "hunter2-secret", token: "tok-123456", nested: { Authorization: "Bearer abc.def", cookie: "sid=zzz" }, note: `mail anna@example.com ${jwt}` },
    });
    const { rows } = await getDb().query<{ raw: string }>("SELECT payload::text AS raw FROM platform.event WHERE request_id = $1", [rid]);
    expect(rows).toHaveLength(1);
    for (const secret of ["hunter2-secret", "tok-123456", "abc.def", "sid=zzz", "anna@example.com", jwt]) {
      expect(rows[0].raw).not.toContain(secret);
    }
    expect(rows[0].raw).toContain("<redacted>");
  });

  it("UPDATE and DELETE on the table are refused @CORE-776 AC3", async () => {
    const rid = `ev-${randomUUID()}`;
    await recordEvent({ module: "api", type: "t", request_id: rid });
    await expect(getDb().query("UPDATE platform.event SET type = 'x' WHERE request_id = $1", [rid])).rejects.toThrow(/append-only/);
    await expect(getDb().query("DELETE FROM platform.event WHERE request_id = $1", [rid])).rejects.toThrow(/append-only/);
  });

  it("platform staff read one request's events; others get 403 @CORE-776 AC4", async () => {
    const rid = `ev-${randomUUID()}`;
    await recordEvent({ module: "api", type: "api.error", status: 500, request_id: rid, payload: { path: "/x" } });
    const ok = await request(app).get(`/api/v1/admin/events?request_id=${rid}`).set("Authorization", staff.auth);
    expect(ok.status).toBe(200);
    expect(ok.body.events).toHaveLength(1);
    expect(ok.body.events[0]).toMatchObject({ request_id: rid, status: 500 });
    const denied = await request(app).get(`/api/v1/admin/events?request_id=${rid}`).set("Authorization", plain.auth);
    expect(denied.status).toBe(403);
    const missing = await request(app).get("/api/v1/admin/events").set("Authorization", staff.auth);
    expect(missing.status).toBe(400);
  });

  it("a failing event write never throws @CORE-776 AC5", async () => {
    await expect(recordEvent({ module: "x".repeat(10), type: "t", status: 2 ** 40 })).resolves.toBeUndefined();
  });
});
