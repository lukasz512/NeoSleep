import { describe, it, expect, afterAll, beforeAll } from "vitest";
import request from "supertest";
import bcrypt from "bcrypt";
import { app } from "../server.js";
import { withTenant, insertStaffUser } from "../db.js";
import { signAuthToken } from "../utils/jwt.js";
import type { StaffRole } from "../db/users.js";

/**
 * CORE-449: the admin's tenant theme, through the real Express stack and real Postgres.
 * Saved in app_config.metadata.theme; null means the app's own teal.
 */
const TENANT_SLUG = process.env.DEFAULT_TENANT_SLUG ?? "test";
const SUFFIX = `${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;
const OCEAN = { primary: "#1d5fa8", secondary: "#e08a1e", radius: 8, intensity: 80, preset: "ocean" };

const created: string[] = [];

async function account(role: StaffRole): Promise<string> {
  return withTenant(TENANT_SLUG, async (client) => {
    const email = `qa-theme-${role}-${SUFFIX}@neosleepcare.com`;
    const hash = await bcrypt.hash("irrelevant-not-logged-in-with", 4);
    const user = await insertStaffUser(client, email, "QA", `Theme ${role}`, role, hash, false);
    created.push(user!.id);
    return `Bearer ${signAuthToken({ id: user!.id, email, role, token_version: 0 })}`;
  });
}

let admin = "";
let rep = "";

beforeAll(async () => {
  admin = await account("admin");
  rep = await account("rep");
});

afterAll(async () => {
  await request(app).delete("/api/v1/config/theme").set("Authorization", admin);
});

describe("tenant theme (CORE-449)", () => {
  it("@CORE-449 AC1 an admin's saved theme comes back on the next load of the config", async () => {
    const put = await request(app).put("/api/v1/config/theme").set("Authorization", admin).send(OCEAN);
    expect(put.status).toBe(200);
    const get = await request(app).get("/api/v1/config/app");
    // CORE-509: a theme sent without a look is stored as "plain" (changed deliberately: the stored shape gained `look`).
    expect(get.body.theme).toEqual({ ...OCEAN, look: "plain" });
  });

  it("@CORE-509 AC1 an aurora theme is saved with its look and comes back after a reload", async () => {
    const AURORA = { primary: "#6d4de0", secondary: "#ff6fb1", radius: 20, intensity: 100, preset: "aurora", look: "aurora" };
    const put = await request(app).put("/api/v1/config/theme").set("Authorization", admin).send(AURORA);
    expect(put.status).toBe(200);
    expect((await request(app).get("/api/v1/config/app")).body.theme).toEqual(AURORA);
  });

  it("@CORE-509 AC6 an unknown look is refused and a theme saved before looks existed still loads as plain", async () => {
    const res = await request(app).put("/api/v1/config/theme").set("Authorization", admin).send({ ...OCEAN, look: "neon" });
    expect(res.status).toBe(400);
    await withTenant(TENANT_SLUG, (client) =>
      client.query(
        `UPDATE app_config SET metadata = COALESCE(metadata, '{}'::jsonb) || jsonb_build_object('theme', $1::jsonb)`,
        [JSON.stringify(OCEAN)],
      ),
    );
    expect((await request(app).get("/api/v1/config/app")).body.theme).toEqual({ ...OCEAN, look: "plain" });
  });

  it("@CORE-449 AC2 reset removes the theme, so the app falls back to its own teal", async () => {
    await request(app).put("/api/v1/config/theme").set("Authorization", admin).send(OCEAN);
    const del = await request(app).delete("/api/v1/config/theme").set("Authorization", admin);
    expect(del.status).toBe(200);
    const get = await request(app).get("/api/v1/config/app");
    expect(get.body.theme).toBeNull();
  });

  it("@CORE-449 AC3 only an admin can change the theme", async () => {
    const put = await request(app).put("/api/v1/config/theme").set("Authorization", rep).send(OCEAN);
    expect(put.status).toBe(403);
    const del = await request(app).delete("/api/v1/config/theme").set("Authorization", rep);
    expect(del.status).toBe(403);
    expect((await request(app).get("/api/v1/config/app")).body.theme).toBeNull();
  });

  it("@CORE-449 AC4 rejects colors that are not #rrggbb, out-of-range knobs and a primary too light to read", async () => {
    const bad = [
      { ...OCEAN, primary: "blue" },
      { ...OCEAN, secondary: "#12345" },
      { ...OCEAN, radius: 99 },
      { ...OCEAN, intensity: 10 },
      { ...OCEAN, primary: "#f5f5f5" },
    ];
    for (const body of bad) {
      const res = await request(app).put("/api/v1/config/theme").set("Authorization", admin).send(body);
      expect(res.status, JSON.stringify(body)).toBe(400);
    }
    expect((await request(app).get("/api/v1/config/app")).body.theme).toBeNull();
  });
});
