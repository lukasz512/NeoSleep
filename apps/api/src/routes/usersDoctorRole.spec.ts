import { describe, it, expect } from "vitest";
import request from "supertest";
import bcrypt from "bcrypt";

import { app } from "../server.js";
import { withTenant, insertStaffUser } from "../db.js";
import { signAuthToken } from "../utils/jwt.js";

/**
 * NEO-310: the Doctor role can be restored by an admin, only for a user who
 * already has a practitioner record and a signed partner agreement (ADR-014).
 */
const TENANT_SLUG = process.env.DEFAULT_TENANT_SLUG ?? "test";

function uniqueSuffix(): string {
  return `${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;
}

async function authFor(role: "admin" | "manager"): Promise<string> {
  return withTenant(TENANT_SLUG, async (client) => {
    const email = `qa-neo310-${role}-${uniqueSuffix()}@neosleepcare.com`;
    const hash = await bcrypt.hash("irrelevant", 4);
    const user = await insertStaffUser(client, email, "Ana", role, role, hash, false);
    return `Bearer ${signAuthToken({ id: user!.id, email, role, token_version: 0 })}`;
  });
}

/** A rep, optionally with the practitioner record and the signed agreement an earlier doctor had. */
async function makeUser(opts: { practitioner: boolean; agreement: boolean }): Promise<string> {
  return withTenant(TENANT_SLUG, async (client) => {
    const email = `qa-neo310-target-${uniqueSuffix()}@neosleepcare.com`;
    const hash = await bcrypt.hash("irrelevant", 4);
    const user = await insertStaffUser(client, email, "Jose", "Velazquez", "rep", hash, false);
    if (opts.practitioner) {
      await client.query(`INSERT INTO practitioner (identity_id, status) SELECT identity_id, 'active' FROM users WHERE id = $1`, [user!.id]);
    }
    if (opts.agreement) {
      await client.query(
        `INSERT INTO file_attachment (entity_type, entity_id, url, storage_provider, path, is_public, metadata)
         VALUES ('user', $1, 'partner/x.pdf', 'supabase', 'partner/x.pdf', false, '{"document_type":"partner_agreement"}')`,
        [user!.id]
      );
    }
    return user!.id;
  });
}

async function roleOf(userId: string): Promise<string> {
  return withTenant(TENANT_SLUG, async (client) => (await client.query<{ role: string }>(`SELECT role FROM user_roles WHERE user_id = $1 ORDER BY created_at ASC LIMIT 1`, [userId])).rows[0]!.role);
}

describe("PATCH /api/v1/users/:id — doctor role", () => {
  it("@NEO-310 AC1 admin sets Doctor for a user with a practitioner record and a signed agreement", async () => {
    const id = await makeUser({ practitioner: true, agreement: true });
    const res = await request(app).patch(`/api/v1/users/${id}`).set("Authorization", await authFor("admin")).send({ role: "doctor" });
    expect(res.status).toBe(200);
    expect(await roleOf(id)).toBe("doctor");
  }, 15000);

  it("@NEO-310 AC2 admin gets a field error on role when the agreement or practitioner is missing", async () => {
    const auth = await authFor("admin");
    for (const opts of [
      { practitioner: false, agreement: false },
      { practitioner: true, agreement: false },
      { practitioner: false, agreement: true },
    ]) {
      const id = await makeUser(opts);
      const res = await request(app).patch(`/api/v1/users/${id}`).set("Authorization", auth).send({ role: "doctor" });
      expect(res.status).toBe(400);
      expect(res.body.field).toBe("role");
      expect(await roleOf(id)).toBe("rep");
    }
  }, 30000);

  it("@NEO-310 AC3 a manager cannot assign Doctor, even for an eligible user", async () => {
    const id = await makeUser({ practitioner: true, agreement: true });
    const res = await request(app).patch(`/api/v1/users/${id}`).set("Authorization", await authFor("manager")).send({ role: "doctor" });
    expect(res.status).toBe(403);
    expect(await roleOf(id)).toBe("rep");
  }, 15000);

  it("@NEO-312 AC1 a role change writes the previous and the new role to the audit log", async () => {
    const id = await makeUser({ practitioner: true, agreement: true });
    const res = await request(app).patch(`/api/v1/users/${id}`).set("Authorization", await authFor("admin")).send({ role: "doctor" });
    expect(res.status).toBe(200);
    const row = await withTenant(TENANT_SLUG, async (client) =>
      (await client.query<{ entity_before: { role?: string } | null; entity_after: { role?: string } }>(
        `SELECT entity_before, entity_after FROM audit_log WHERE entity_type = 'User' AND entity_id = $1 AND action = 'update' ORDER BY created_at DESC LIMIT 1`,
        [id]
      )).rows[0]
    );
    expect(row?.entity_before?.role).toBe("rep");
    expect(row?.entity_after.role).toBe("doctor");
  }, 15000);

  it("@NEO-314 AC1 Doctor is refused when the practitioner is inactive or has withdrawn data consent", async () => {
    const auth = await authFor("admin");
    for (const setClause of ["status = 'inactive'", "status = 'pending_approval'", "data_consent_withdrawn_at = now()"]) {
      const id = await makeUser({ practitioner: true, agreement: true });
      await withTenant(TENANT_SLUG, async (client) => {
        await client.query(`UPDATE practitioner SET ${setClause} WHERE identity_id = (SELECT identity_id FROM users WHERE id = $1)`, [id]);
      });
      const res = await request(app).patch(`/api/v1/users/${id}`).set("Authorization", auth).send({ role: "doctor" });
      expect(res.status).toBe(400);
      expect(res.body.field).toBe("role");
      expect(await roleOf(id)).toBe("rep");
    }
  }, 30000);

  it("@NEO-314 AC2 Doctor is still granted for an active practitioner with consent and an agreement", async () => {
    const id = await makeUser({ practitioner: true, agreement: true });
    const res = await request(app).patch(`/api/v1/users/${id}`).set("Authorization", await authFor("admin")).send({ role: "doctor" });
    expect(res.status).toBe(200);
    expect(await roleOf(id)).toBe("doctor");
  }, 15000);

  it("@NEO-329 AC1 the refusal names an active practitioner record and keeps field role", async () => {
    const id = await makeUser({ practitioner: false, agreement: true });
    const res = await request(app).patch(`/api/v1/users/${id}`).set("Authorization", await authFor("admin")).send({ role: "doctor" });
    expect(res.status).toBe(400);
    expect(res.body.field).toBe("role");
    expect(JSON.stringify(res.body)).toContain("active practitioner record");
  }, 15000);

  it("@NEO-312 AC2 editing other fields of an existing doctor without an agreement still saves", async () => {
    const id = await makeUser({ practitioner: false, agreement: false });
    await withTenant(TENANT_SLUG, async (client) => {
      await client.query(`UPDATE user_roles SET role = 'doctor' WHERE user_id = $1`, [id]);
    });
    const res = await request(app).patch(`/api/v1/users/${id}`).set("Authorization", await authFor("admin")).send({ role: "doctor", status: "inactive" });
    expect(res.status).toBe(200);
    expect(await roleOf(id)).toBe("doctor");
  }, 15000);
});
