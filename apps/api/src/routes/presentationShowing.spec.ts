import { describe, it, expect } from "vitest";
import request from "supertest";
import bcrypt from "bcrypt";
import { app } from "../server.js";
import { withTenant, insertStaffUser } from "../db.js";
import { signAuthToken } from "../utils/jwt.js";

/**
 * CORE-440: presenting a deck records time and a silent 0-10 rating per
 * slide. Real Express stack, real Postgres (CLAUDE.md rule 5).
 */
const TENANT_SLUG = process.env.DEFAULT_TENANT_SLUG ?? "test";

async function authFor(role: "admin" | "rep"): Promise<string> {
  const email = `qa-showing-${role}-${Date.now()}-${Math.random().toString(36).slice(2, 8)}@neosleepcare.com`;
  const hash = await bcrypt.hash("irrelevant-not-logged-in-with", 4);
  const user = await withTenant(TENANT_SLUG, (client) => insertStaffUser(client, email, "QA", role, role, hash, false));
  return `Bearer ${signAuthToken({ id: user!.id, email, role, token_version: 0 })}`;
}

async function newPresentation(auth: string): Promise<string> {
  const res = await request(app)
    .post("/api/v1/presentation")
    .set("Authorization", auth)
    .send({ title: `Showing deck ${Date.now()}`, file_url: "https://example.com/deck.pdf" });
  expect(res.status).toBe(201);
  return res.body.id as string;
}

const showing = {
  started_at: "2026-12-11T10:00:00.000Z",
  ended_at: "2026-12-11T10:05:00.000Z",
  slide_views: [
    { slide: 1, duration_sec: 20, rating: 6 },
    { slide: 2, duration_sec: 168, rating: 10 },
    { slide: 3, duration_sec: 12, rating: null },
  ],
};

describe("/api/v1/presentation/:id/showing (CORE-440)", () => {
  it("@CORE-440 AC3 saves a showing with time and rating per slide and lists it back", async () => {
    const admin = await authFor("admin");
    const id = await newPresentation(admin);

    const saved = await request(app).post(`/api/v1/presentation/${id}/showing`).set("Authorization", admin).send(showing);
    expect(saved.status).toBe(201);

    const listed = await request(app).get(`/api/v1/presentation/${id}/showing`).set("Authorization", admin);
    expect(listed.status).toBe(200);
    expect(listed.body.items).toHaveLength(1);
    expect(listed.body.items[0].slide_views).toEqual(showing.slide_views);
    expect(listed.body.items[0].average_rating).toBe(8);
    expect(listed.body.items[0].total_duration_sec).toBe(200);
  });

  it("@CORE-440 AC2 keeps a never-rated slide as null, not 0, and rejects ratings outside 0-10", async () => {
    const admin = await authFor("admin");
    const id = await newPresentation(admin);
    const ok = await request(app).post(`/api/v1/presentation/${id}/showing`).set("Authorization", admin).send(showing);
    expect(ok.body.slide_views[2].rating).toBeNull();

    for (const rating of [11, -1, 4.5]) {
      const bad = await request(app)
        .post(`/api/v1/presentation/${id}/showing`)
        .set("Authorization", admin)
        .send({ ...showing, slide_views: [{ slide: 1, duration_sec: 5, rating }] });
      expect(bad.status).toBe(400);
    }
  });

  it("@CORE-440 AC1 rejects a showing that ends before it starts or has negative time", async () => {
    const admin = await authFor("admin");
    const id = await newPresentation(admin);
    const backwards = await request(app)
      .post(`/api/v1/presentation/${id}/showing`)
      .set("Authorization", admin)
      .send({ ...showing, ended_at: "2026-12-11T09:00:00.000Z" });
    expect(backwards.status).toBe(400);
    const negative = await request(app)
      .post(`/api/v1/presentation/${id}/showing`)
      .set("Authorization", admin)
      .send({ ...showing, slide_views: [{ slide: 1, duration_sec: -3, rating: 5 }] });
    expect(negative.status).toBe(400);
  });

  it("@CORE-440 AC5 refuses a rep (403) and an unknown presentation (404)", async () => {
    const admin = await authFor("admin");
    const rep = await authFor("rep");
    const id = await newPresentation(admin);
    expect((await request(app).post(`/api/v1/presentation/${id}/showing`).set("Authorization", rep).send(showing)).status).toBe(403);
    expect((await request(app).get(`/api/v1/presentation/${id}/showing`).set("Authorization", rep)).status).toBe(403);
    const missing = "11111111-1111-4111-8111-111111111111";
    expect((await request(app).post(`/api/v1/presentation/${missing}/showing`).set("Authorization", admin).send(showing)).status).toBe(404);
  });

  it("@CORE-440 AC6 stores the showing in the tenant's own schema", async () => {
    const admin = await authFor("admin");
    const id = await newPresentation(admin);
    await request(app).post(`/api/v1/presentation/${id}/showing`).set("Authorization", admin).send(showing);
    const rows = await withTenant(TENANT_SLUG, async (client) =>
      (await client.query("SELECT slide_views FROM presentation_showing WHERE presentation_id = $1", [id])).rows
    );
    expect(rows).toHaveLength(1);
  });
});
