import { describe, it, expect, afterAll } from "vitest";
import request from "supertest";
import bcrypt from "bcrypt";
import { app } from "../server.js";
import { getDb } from "./connection.js";
import { withTenant } from "./tenant.js";
import { insertStaffUser } from "./users.js";
import { seedMxDeck, MX_DECK_SEED_KEY } from "./seedMxDeck.js";
import { signAuthToken } from "../utils/jwt.js";

/**
 * CORE-521 (CORE-500 AC8): the MX deck is seeded per tenant and one tenant never reads another's deck.
 * Real Express stack, real Postgres, two real tenant schemas.
 */
const TENANT_SLUG = process.env.DEFAULT_TENANT_SLUG ?? "test";
const OTHER = `tenant_core521_${Date.now()}`;

afterAll(async () => {
  await getDb().query(`DROP SCHEMA IF EXISTS "${OTHER}" CASCADE`);
});

async function repAuth(): Promise<string> {
  const email = `qa-mxdeck-${Date.now()}-${Math.random().toString(36).slice(2, 8)}@neosleepcare.com`;
  const hash = await bcrypt.hash("irrelevant-not-logged-in-with", 4);
  const user = await withTenant(TENANT_SLUG, (c) => insertStaffUser(c, email, "QA", "rep", "rep", hash, false));
  return `Bearer ${signAuthToken({ id: user!.id, email, role: "rep", token_version: 0 })}`;
}

async function seededId(slug: string): Promise<string> {
  const { rows } = await getDb().query<{ id: string }>(`SELECT id FROM "${slug}".presentation WHERE metadata->>'seed' = $1 AND deleted_at IS NULL`, [MX_DECK_SEED_KEY]);
  expect(rows).toHaveLength(1);
  return rows[0]!.id;
}

describe("MX deck seed (CORE-521)", () => {
  it("@CORE-521 AC8 seeds the MX deck once per tenant and a rep opens it in the presenter", async () => {
    await withTenant(TENANT_SLUG, (c) => seedMxDeck(c));
    expect(await withTenant(TENANT_SLUG, (c) => seedMxDeck(c))).toBeNull();
    const id = await seededId(TENANT_SLUG);

    const res = await request(app).get(`/api/v1/presentation/${id}/deck.html`).set("Authorization", await repAuth());
    expect(res.status).toBe(200);
    expect((res.text.match(/<section/g) ?? []).length).toBe(10);
    expect(res.text).toContain("data:image/");
    expect(res.text).not.toContain("/_blob/");

    const list = await request(app).get("/api/v1/presentation").set("Authorization", await repAuth());
    expect(JSON.stringify(list.body)).toContain(id);
    expect(JSON.stringify(list.body)).not.toContain("<section");
  });

  it("@CORE-521 AC8 a tenant cannot read another tenant's seeded deck", async () => {
    await getDb().query("SELECT create_tenant_schema($1)", [OTHER]);
    const client = await getDb().connect();
    try {
      await client.query(`SET search_path TO "${OTHER}", public, extensions`);
      expect(await seedMxDeck(client)).not.toBeNull();
    } finally {
      client.release();
    }
    const otherId = await seededId(OTHER);

    const res = await request(app).get(`/api/v1/presentation/${otherId}/deck.html`).set("Authorization", await repAuth());
    expect(res.status).toBe(404);
    const list = await request(app).get("/api/v1/presentation").set("Authorization", await repAuth());
    expect(JSON.stringify(list.body)).not.toContain(otherId);
  });

  it("@CORE-521 AC8 two instances booting at once seed one deck, and an earlier untouched duplicate is hidden", async () => {
    const wipe = () => withTenant(TENANT_SLUG, (c) => c.query(`DELETE FROM presentation WHERE metadata->>'seed' = $1`, [MX_DECK_SEED_KEY]));
    const live = async () =>
      (await getDb().query(`SELECT id FROM "${TENANT_SLUG}".presentation WHERE metadata->>'seed' = $1 AND deleted_at IS NULL`, [MX_DECK_SEED_KEY])).rows;

    for (let round = 0; round < 3; round++) {
      await wipe();
      await Promise.all([1, 2, 3].map(() => withTenant(TENANT_SLUG, (c) => seedMxDeck(c))));
      expect(await live()).toHaveLength(1);
    }

    await withTenant(TENANT_SLUG, (c) =>
      c.query(
        `INSERT INTO presentation (title, file_url, locale, status, metadata, created_at)
         SELECT title, file_url, locale, status, metadata, created_at + interval '1 second' FROM presentation WHERE metadata->>'seed' = $1`,
        [MX_DECK_SEED_KEY]
      )
    );
    await withTenant(TENANT_SLUG, (c) => seedMxDeck(c));
    expect(await live()).toHaveLength(1);
  });

  it("@NEO-334 AC1 a shipped deck fix reaches an untouched copy, never one edited in the app", async () => {
    await withTenant(TENANT_SLUG, (c) => seedMxDeck(c));
    const id = await seededId(TENANT_SLUG);
    const html = async () =>
      (await getDb().query<{ html: string }>(`SELECT html FROM "${TENANT_SLUG}".presentation_deck WHERE presentation_id = $1`, [id])).rows[0]!.html;
    const shipped = await html();
    const setOld = (editor: string | null) =>
      withTenant(TENANT_SLUG, (c) => c.query(`UPDATE presentation_deck SET html = '<section>old</section>', updated_by = $2 WHERE presentation_id = $1`, [id, editor]));

    await setOld(null);
    await withTenant(TENANT_SLUG, (c) => seedMxDeck(c));
    expect(await html()).toBe(shipped);

    const { rows } = await getDb().query<{ id: string }>(`SELECT id FROM "${TENANT_SLUG}".users LIMIT 1`);
    await setOld(rows[0]!.id);
    await withTenant(TENANT_SLUG, (c) => seedMxDeck(c));
    expect(await html()).toBe("<section>old</section>");
  });
});
