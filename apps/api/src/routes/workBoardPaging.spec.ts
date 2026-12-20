import { describe, it, expect, afterAll, beforeAll } from "vitest";
import request from "supertest";
import bcrypt from "bcrypt";
import { createHash } from "node:crypto";
import { app } from "../server.js";
import { getDb, withTenant, insertStaffUser } from "../db.js";
import { signAuthToken } from "../utils/jwt.js";

/**
 * Board list paging, filters and archive (CORE-195, docs/stories/CORE-195-board-pagination-filters.md)
 * through the real Express stack and real Postgres. Own team key per run.
 */
const TENANT_SLUG = process.env.DEFAULT_TENANT_SLUG ?? "test";
const SUFFIX = `${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;
const TEAM = `P${Math.random().toString(36).slice(2, 8).toUpperCase().replace(/[^A-Z0-9]/g, "X")}`;
const AGENT_TOKEN = `agent-${SUFFIX}`;
const BASE = "/api/v1/platform/work";

interface Row {
  key: string;
  status: string;
}

describe("work board paging, filters and archive", () => {
  let auth = "";
  const previousHash = process.env.WORK_BOARD_AGENT_TOKEN_SHA256;

  const list = (query: string) =>
    request(app).get(`${BASE}/items?team=${TEAM}${query}`).set("Authorization", auth);

  async function seed(
    title: string,
    status: string,
    extra: { labels?: string[]; assignee?: string } = {},
    daysAgo = 0,
  ): Promise<string> {
    const res = await request(app)
      .post(`${BASE}/items`)
      .set("Authorization", auth)
      .send({ team: TEAM, title, labels: extra.labels });
    expect(res.status).toBe(201);
    const key: string = res.body.item.key;
    await getDb().query(
      `UPDATE platform.work_item SET status = $2, status_changed_at = now() - make_interval(days => $3), assignee = $5
        WHERE team_key = $1 AND number = $4`,
      [TEAM, status, daysAgo, Number(key.split("-")[1]), extra.assignee ?? null],
    );
    return key;
  }

  beforeAll(async () => {
    process.env.WORK_BOARD_AGENT_TOKEN_SHA256 = createHash("sha256").update(AGENT_TOKEN).digest("hex");
    const email = `qa-wbp-${SUFFIX}@neosleepcare.com`;
    await withTenant(TENANT_SLUG, async (client) => {
      const user = await insertStaffUser(client, email, "QA", "Paging", "admin", await bcrypt.hash("x-not-used", 4), false);
      auth = `Bearer ${signAuthToken({ id: user!.id, email, role: "admin", token_version: 0 })}`;
    });
    await getDb().query(`INSERT INTO platform.users (email, name, role, is_active) VALUES ($1, 'QA Paging', 'owner', true)`, [email]);
    await getDb().query(`INSERT INTO platform.work_team (key, name, kind, sort_order) VALUES ($1, 'QA team', 'client', 999)`, [TEAM]);

    await seed("open one", "building", { labels: ["Alpha", "Beta"], assignee: "Ann" });
    await seed("open two needle", "approved", { labels: ["alpha"] });
    for (let i = 1; i <= 7; i++) await seed(`done ${i}`, "done", {}, i);
    await seed("old done", "done", { labels: ["Alpha"] }, 60);
    await seed("old canceled", "canceled", {}, 90);
    await seed("recent canceled", "canceled", {}, 1);
  });

  afterAll(async () => {
    if (previousHash === undefined) delete process.env.WORK_BOARD_AGENT_TOKEN_SHA256;
    else process.env.WORK_BOARD_AGENT_TOKEN_SHA256 = previousHash;
    await getDb().query("DELETE FROM platform.work_item WHERE team_key = $1", [TEAM]);
    await getDb().query("DELETE FROM platform.work_team WHERE key = $1", [TEAM]);
    await getDb().query("DELETE FROM platform.users WHERE lower(email) LIKE $1", [`qa-wbp-${SUFFIX}@%`]);
  });

  it("@CORE-195 AC1 hides done and canceled unless closed=1 or the status is explicit", async () => {
    const open = await list("");
    expect(open.status).toBe(200);
    expect(open.body.items.map((i: Row) => i.status).sort()).toEqual(["approved", "building"]);
    // The tickets stay out, the heading counts do not.
    expect(open.body.counts).toMatchObject({ approved: 1, building: 1, done: 8, canceled: 2 });
    expect((await list("&closed=1")).body.items).toHaveLength(12);
    const done = await list("&status=done");
    expect(done.body.items).toHaveLength(8);
  });

  it("@CORE-195 AC2 pages one status with a cursor: no repeats, no gaps, last page null", async () => {
    const seen: string[] = [];
    let cursor: string | null = null;
    let pages = 0;
    do {
      const res = await list(`&status=done&limit=3${cursor ? `&cursor=${encodeURIComponent(cursor)}` : ""}`);
      expect(res.status).toBe(200);
      expect(res.body.items.length).toBeLessThanOrEqual(3);
      seen.push(...res.body.items.map((i: Row) => i.key));
      cursor = res.body.next_cursor;
      pages++;
    } while (cursor && pages < 10);
    expect(pages).toBe(3);
    expect(new Set(seen).size).toBe(8);
    expect(seen).toHaveLength(8);
  });

  it("@CORE-195 AC2 limit caps each status separately and a cursor needs exactly one status", async () => {
    const res = await list("&closed=1&limit=2");
    const byStatus = (s: string) => res.body.items.filter((i: Row) => i.status === s).length;
    expect(byStatus("done")).toBe(2);
    expect(byStatus("canceled")).toBe(2);
    expect(byStatus("building")).toBe(1);
    expect((await list("&closed=1&limit=2&cursor=abc")).status).toBe(400);
  });

  it("@CORE-195 AC3 counts are per status for the filter, regardless of limit", async () => {
    const res = await list("&closed=1&limit=1");
    expect(res.body.counts).toMatchObject({ building: 1, approved: 1, done: 8, canceled: 2 });
    const filtered = await list("&closed=1&label=alpha");
    expect(filtered.body.counts).toMatchObject({ building: 1, approved: 1, done: 1 });
  });

  it("@CORE-195 AC4 filters by label (all, any case), assignee and text on the server", async () => {
    expect((await list("&label=ALPHA,beta")).body.items.map((i: Row) => i.status)).toEqual(["building"]);
    expect((await list("&assignee=Ann")).body.items).toHaveLength(1);
    const q = await list("&q=needle");
    expect(q.body.items).toHaveLength(1);
    expect(q.body.items[0].title).toBe("open two needle");
  });

  it("@CORE-195 AC5 archived tickets leave lists and counts but stay readable by key", async () => {
    const key = await seed("to archive", "done", {}, 5);
    await getDb().query(`UPDATE platform.work_item SET archived_at = now() WHERE team_key = $1 AND number = $2`, [TEAM, Number(key.split("-")[1])]);
    const res = await list("&status=done&limit=50");
    expect(res.body.items.map((i: Row) => i.key)).not.toContain(key);
    expect(res.body.counts.done).toBe(8);
    expect((await request(app).get(`${BASE}/items/${key}`).set("Authorization", auth)).status).toBe(200);
  });

  it("@CORE-195 AC6 archive endpoint archives old closed tickets, counts them, and guards callers", async () => {
    const asAgent = await request(app).post(`${BASE}/archive`).set("X-Agent-Token", AGENT_TOKEN).send({ days: 30 });
    expect(asAgent.status).toBe(403);
    expect((await request(app).post(`${BASE}/archive`).set("Authorization", auth).send({ days: 0 })).status).toBe(400);
    const res = await request(app).post(`${BASE}/archive`).set("Authorization", auth).send({ days: 30 });
    expect(res.status).toBe(200);
    expect(res.body.archived).toBeGreaterThanOrEqual(2);
    const left = await list("&closed=1&limit=50");
    expect(left.body.items.map((i: { title: string }) => i.title)).not.toContain("old done");
    expect(left.body.items.map((i: { title: string }) => i.title)).not.toContain("old canceled");
    expect(left.body.items.map((i: { title: string }) => i.title)).toContain("recent canceled");
  });
});
