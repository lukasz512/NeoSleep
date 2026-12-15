import { describe, it, expect } from "vitest";
import request from "supertest";
import bcrypt from "bcrypt";
import { app } from "../server.js";
import { withTenant, insertStaffUser } from "../db.js";
import { signAuthToken } from "../utils/jwt.js";

/**
 * CORE-519: an HTML deck is created, edited and read back inside the app. Real Express stack, real Postgres.
 */
const TENANT_SLUG = process.env.DEFAULT_TENANT_SLUG ?? "test";

async function authFor(role: "admin" | "rep"): Promise<string> {
  const email = `qa-deck-${role}-${Date.now()}-${Math.random().toString(36).slice(2, 8)}@neosleepcare.com`;
  const hash = await bcrypt.hash("irrelevant-not-logged-in-with", 4);
  const user = await withTenant(TENANT_SLUG, (client) => insertStaffUser(client, email, "QA", role, role, hash, false));
  return `Bearer ${signAuthToken({ id: user!.id, email, role, token_version: 0 })}`;
}

const HTML = `<style>section{color:#fff}</style><section><h1>One</h1><aside>note</aside></section><section><h1>Two</h1></section>`;

describe("/api/v1/presentation-deck (CORE-519)", () => {
  it("@CORE-519 AC4 creates a deck, saves an edit and serves the edited source back", async () => {
    const admin = await authFor("admin");
    const created = await request(app).post("/api/v1/presentation-deck").set("Authorization", admin).send({ title: `Deck ${Date.now()}`, html: HTML });
    expect(created.status).toBe(201);
    const id = created.body.id as string;
    expect(created.body.file_url).toBe(`/api/v1/presentation/${id}/deck.html`);

    const edited = HTML.replace("One", "Edited one");
    const saved = await request(app).put(`/api/v1/presentation/${id}/deck`).set("Authorization", admin).send({ html: edited });
    expect(saved.status).toBe(200);

    const read = await request(app).get(`/api/v1/presentation/${id}/deck.html`).set("Authorization", admin);
    expect(read.status).toBe(200);
    expect(read.text).toBe(edited);
  });

  it("@CORE-519 AC4 rejects an empty deck or one without a slide", async () => {
    const admin = await authFor("admin");
    for (const html of ["", "<p>no slides</p>"]) {
      const res = await request(app).post("/api/v1/presentation-deck").set("Authorization", admin).send({ title: "Bad", html });
      expect(res.status).toBe(400);
    }
  });

  it("@CORE-519 AC4 keeps the deck body out of the presentation list", async () => {
    const admin = await authFor("admin");
    const created = await request(app).post("/api/v1/presentation-deck").set("Authorization", admin).send({ title: `List ${Date.now()}`, html: HTML });
    const list = await request(app).get("/api/v1/presentation").set("Authorization", admin);
    expect(JSON.stringify(list.body)).toContain(created.body.id);
    expect(JSON.stringify(list.body)).not.toContain("<section");
  });

  it("@CORE-519 AC4 a rep cannot write a deck (403) but can read it to present", async () => {
    const admin = await authFor("admin");
    const rep = await authFor("rep");
    const created = await request(app).post("/api/v1/presentation-deck").set("Authorization", admin).send({ title: `Rep ${Date.now()}`, html: HTML });
    const id = created.body.id as string;
    expect((await request(app).post("/api/v1/presentation-deck").set("Authorization", rep).send({ title: "x", html: HTML })).status).toBe(403);
    expect((await request(app).put(`/api/v1/presentation/${id}/deck`).set("Authorization", rep).send({ html: HTML })).status).toBe(403);
    expect((await request(app).get(`/api/v1/presentation/${id}/deck.html`).set("Authorization", rep)).status).toBe(200);
  });
});
