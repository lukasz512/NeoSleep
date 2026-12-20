import { describe, it, expect } from "vitest";
import request from "supertest";
import bcrypt from "bcrypt";
import type { PoolClient } from "pg";
import { app } from "../server.js";
import { withTenant, insertStaffUser, getGlobalTerritoryId } from "../db.js";
import { signAuthToken } from "../utils/jwt.js";

/**
 * CORE-387 AC4: Delete lives in the entity card for admin AND manager. Real Postgres,
 * tokens signed for really inserted users (same pattern as routes/leads.spec.ts).
 */
const TENANT_SLUG = process.env.DEFAULT_TENANT_SLUG ?? "test";

function uniqueSuffix(): string {
  return `${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;
}

async function insertUser(
  client: PoolClient,
  role: "manager" | "rep",
  territoryId: string,
): Promise<{ id: string; token: string }> {
  const email = `qa-delete-${role}-${uniqueSuffix()}@neosleepcare.com`;
  const hash = await bcrypt.hash("irrelevant-not-logged-in-with", 4);
  const user = await insertStaffUser(client, email, "QA", "Delete", role, hash, false, null, null, territoryId);
  return { id: user!.id, token: signAuthToken({ id: user!.id, email, role, token_version: 0 }) };
}

async function setup() {
  return withTenant(TENANT_SLUG, async (client) => {
    const global = await getGlobalTerritoryId(client);
    return {
      manager: await insertUser(client, "manager", global),
      rep: await insertUser(client, "rep", global),
      target: await insertUser(client, "rep", global),
    };
  });
}

describe("DELETE /api/v1/users/:id (CORE-387)", () => {
  it("@CORE-387 AC4 lets a manager delete a user", async () => {
    const { manager, target } = await setup();
    const res = await request(app).delete(`/api/v1/users/${target.id}`).set("Authorization", `Bearer ${manager.token}`);
    expect(res.status).toBeLessThan(300);
  }, 20000);

  it("@CORE-387 AC4 still refuses a rep", async () => {
    const { rep, target } = await setup();
    const res = await request(app).delete(`/api/v1/users/${target.id}`).set("Authorization", `Bearer ${rep.token}`);
    expect(res.status).toBe(403);
  }, 20000);
});
