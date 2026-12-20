import { describe, it, expect } from "vitest";
import request from "supertest";
import bcrypt from "bcrypt";
import { app } from "../server.js";
import { withTenant, insertStaffUser, insertPractitioner, insertPatient } from "../db.js";
import { signAuthToken } from "../utils/jwt.js";
import type { StaffRole } from "../db/users.js";

/**
 * CORE-670 AC6: the owner Panel's Doctors summary (all / new in 30 days / active / inactive).
 * Real Express stack + real Postgres; counts are compared as deltas because other specs leave doctors behind.
 */
const TENANT_SLUG = process.env.DEFAULT_TENANT_SLUG ?? "test";
const suffix = (): string => `${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;

async function staff(role: StaffRole): Promise<string> {
  return withTenant(TENANT_SLUG, async (client) => {
    const email = `qa-core670-${role}-${suffix()}@neosleepcare.com`;
    const hash = await bcrypt.hash("irrelevant-not-logged-in-with", 4);
    const user = await insertStaffUser(client, email, "QA", "Owner", role, hash, false);
    return `Bearer ${signAuthToken({ id: user!.id, email, role, token_version: 0 })}`;
  });
}

interface Summary { total: number; new: number; active: number; inactive: number }
const read = async (auth: string): Promise<Summary> => (await request(app).get("/api/v1/doctors/summary").set("Authorization", auth)).body;

describe("owner Panel doctors summary (CORE-670)", () => {
  it("@CORE-670 AC6 counts all, new, active and inactive doctors", async () => {
    const admin = await staff("admin");
    const before = await read(admin);

    await withTenant(TENANT_SLUG, async (client) => {
      const fresh = await insertPractitioner(client, { first_name: "New", last_name: `Doc-${suffix()}`, email: `qa-core670-new-${suffix()}@neosleepcare.com` });
      await insertPatient(client, { first_name: "Pat", last_name: `Ient-${suffix()}`, practitioner_id: fresh.id });
      const old = await insertPractitioner(client, { first_name: "Old", last_name: `Doc-${suffix()}`, email: `qa-core670-old-${suffix()}@neosleepcare.com` });
      await client.query("UPDATE practitioner SET created_at = now() - interval '90 days' WHERE id = $1", [old.id]);
    });

    const after = await read(admin);
    expect(after.total - before.total).toBe(2);
    expect(after.new - before.new).toBe(1);
    expect(after.active - before.active).toBe(1);
    expect(after.inactive - before.inactive).toBe(1);
    expect(after.active + after.inactive).toBe(after.total);
  });

  it("@CORE-670 AC7 a doctor is refused", async () => {
    const res = await request(app).get("/api/v1/doctors/summary").set("Authorization", await staff("doctor"));
    expect(res.status).toBe(403);
  });
});
