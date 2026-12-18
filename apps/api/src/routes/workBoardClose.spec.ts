import { describe, it, expect, afterAll, beforeAll } from "vitest";
import request from "supertest";
import { createHash } from "node:crypto";
import bcrypt from "bcrypt";
import { app } from "../server.js";
import { getDb, withTenant, insertStaffUser } from "../db.js";
import { signAuthToken } from "../utils/jwt.js";

/**
 * CORE-388 AC3: a session may move Needs Review to Done only with an evidence payload on a ticket
 * that passed verification. The server enforces it, so no client can skip the gate.
 */
const TENANT_SLUG = process.env.DEFAULT_TENANT_SLUG ?? "test";
const SUFFIX = `${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;
const TEAM = `C${Math.random().toString(36).slice(2, 8).toUpperCase().replace(/[^A-Z0-9]/g, "X")}`;
const BASE = "/api/v1/platform/work";
const SHA = "a".repeat(40);
const FIELDS = { problem: "Closing needs proof.", change: "- gate", done_when: "- A test proves it" };
const CHECKLIST = { story_acs: true, new_test: true, tests_green: true, reviewed: true, handover: true, landed: true, no_hold: true };
const EVIDENCE = { ci_sha: SHA, checklist: CHECKLIST };

describe("session closes a ticket only with evidence (CORE-388)", () => {
  let token: string;
  let admin: string;

  const patch = (key: string, body: Record<string, unknown>) =>
    request(app).patch(`${BASE}/items/${key}`).set("X-Session-Token", token).send(body);

  /** A ticket in Needs Review that passed verification; `over` changes one column to break a rule. */
  async function staged(over: { labels?: string[]; verify?: string | null; ac_map?: unknown; before_after?: string | null; links?: unknown } = {}): Promise<string> {
    const created = await request(app)
      .post(`${BASE}/items`)
      .set("X-Session-Token", token)
      .send({ team: TEAM, title: `Close gate ${SUFFIX}`, ...FIELDS });
    const key = created.body.item.key as string;
    const links = over.links ?? [
      { kind: "artifact", url: "https://claude.ai/artifact/x" },
      { kind: "ci", url: "https://github.com/x/y/actions/runs/1", state: "pass" },
    ];
    const acMap = over.ac_map ?? [{ ac: "AC1", tests: [{ name: "t", file: "t.spec.ts", status: "pass" }] }];
    await getDb().query(
      `UPDATE platform.work_item SET status = 'needs_review', git_sha = $2, git_state = 'dev', verify_state = $3,
              labels = $4, before_after = $5, ac_map = $6::jsonb, links = $7::jsonb
        WHERE team_key = $1 AND number = $8`,
      [
        TEAM,
        SHA,
        over.verify === undefined ? "pass" : over.verify,
        over.labels ?? [],
        over.before_after === undefined ? "Before: x. After: y." : over.before_after,
        JSON.stringify(acMap),
        JSON.stringify(links),
        Number(key.split("-")[1]),
      ],
    );
    return key;
  }

  beforeAll(async () => {
    const email = `qa-close-${SUFFIX}@neosleepcare.com`;
    await withTenant(TENANT_SLUG, async (client) => {
      const hash = await bcrypt.hash("irrelevant-not-logged-in-with", 4);
      const user = await insertStaffUser(client, email, "QA", "Close gate", "admin", hash, false);
      admin = `Bearer ${signAuthToken({ id: user!.id, email, role: "admin", token_version: 0 })}`;
    });
    await getDb().query(`INSERT INTO platform.users (email, name, role, is_active) VALUES ($1, 'QA Close gate', 'owner', true)`, [email]);
    await getDb().query(`INSERT INTO platform.work_team (key, name, kind, sort_order) VALUES ($1, 'QA close', 'client', 999)`, [TEAM]);
    const issued = await request(app).post(`${BASE}/session-tokens`).set("Authorization", admin).send({ name: `QA close ${SUFFIX}` });
    token = issued.body.token;
  }, 60_000);

  afterAll(async () => {
    await getDb().query("DELETE FROM platform.work_item WHERE team_key = $1", [TEAM]);
    await getDb().query("DELETE FROM platform.work_team WHERE key = $1", [TEAM]);
    await getDb().query("DELETE FROM platform.work_session_token WHERE name LIKE $1", [`%${SUFFIX}`]);
    await getDb().query("DELETE FROM platform.users WHERE lower(email) = $1", [`qa-close-${SUFFIX}@neosleepcare.com`]);
  });

  async function statusOf(key: string): Promise<string> {
    const r = await getDb().query<{ status: string }>("SELECT status FROM platform.work_item WHERE team_key = $1 AND number = $2", [TEAM, Number(key.split("-")[1])]);
    return r.rows[0]!.status;
  }

  it("@CORE-388 AC3 Done is refused without evidence", async () => {
    const key = await staged();
    const res = await patch(key, { status: "done" });
    expect(res.status).toBeGreaterThanOrEqual(400);
    expect(await statusOf(key)).toBe("needs_review");
  });

  it("@CORE-388 AC3 Done is accepted with full evidence and the evidence is stored", async () => {
    const key = await staged();
    const res = await patch(key, { status: "done", evidence: EVIDENCE });
    expect(res.status).toBe(200);
    expect(await statusOf(key)).toBe("done");
    const ev = await getDb().query<{ body: string | null }>(
      `SELECT e.body FROM platform.work_item_event e JOIN platform.work_item i ON i.id = e.item_id
        WHERE i.team_key = $1 AND i.number = $2 AND e.to_status = 'done'`,
      [TEAM, Number(key.split("-")[1])],
    );
    expect(ev.rows[0]?.body).toContain(SHA);
  });

  it("@CORE-388 AC3 Done is refused when verification has not passed", async () => {
    const key = await staged({ verify: null });
    expect((await patch(key, { status: "done", evidence: EVIDENCE })).status).toBeGreaterThanOrEqual(400);
    expect(await statusOf(key)).toBe("needs_review");
  });

  it("@CORE-388 AC3 Done is refused with a hold label", async () => {
    const key = await staged({ labels: ["hold"] });
    expect((await patch(key, { status: "done", evidence: EVIDENCE })).status).toBeGreaterThanOrEqual(400);
    expect(await statusOf(key)).toBe("needs_review");
  });

  it("@CORE-388 AC3 Done is refused when evidence names another commit or has an open item", async () => {
    const key = await staged();
    const other = await patch(key, { status: "done", evidence: { ci_sha: "b".repeat(40), checklist: CHECKLIST } });
    expect(other.status).toBeGreaterThanOrEqual(400);
    const open = await patch(key, { status: "done", evidence: { ci_sha: SHA, checklist: { ...CHECKLIST, reviewed: false } } });
    expect(open.status).toBeGreaterThanOrEqual(400);
    expect(await statusOf(key)).toBe("needs_review");
  });

  it("@CORE-388 AC3 Done is refused with an AC that has no test, or no before/after", async () => {
    const noTest = await staged({ ac_map: [{ ac: "AC1", tests: [] }] });
    expect((await patch(noTest, { status: "done", evidence: EVIDENCE })).status).toBeGreaterThanOrEqual(400);
    const noBa = await staged({ before_after: null });
    expect((await patch(noBa, { status: "done", evidence: EVIDENCE })).status).toBeGreaterThanOrEqual(400);
    expect(await statusOf(noTest)).toBe("needs_review");
    expect(await statusOf(noBa)).toBe("needs_review");
  });

  const AGENT_TOKEN = `agent-close-${SUFFIX}`;
  const agentPatch = (key: string, body: Record<string, unknown>) =>
    request(app).patch(`${BASE}/items/${key}`).set("X-Agent-Token", AGENT_TOKEN).send(body);

  it("@CORE-388 AC5 the agent closes only a ticket a session marked ready-to-close, with evidence", async () => {
    const prev = process.env.WORK_BOARD_AGENT_TOKEN_SHA256;
    process.env.WORK_BOARD_AGENT_TOKEN_SHA256 = createHash("sha256").update(AGENT_TOKEN).digest("hex");
    try {
      const key = await staged();
      expect((await agentPatch(key, { status: "done" })).status).toBeGreaterThanOrEqual(400);
      expect((await agentPatch(key, { status: "done", evidence: EVIDENCE })).status).toBeGreaterThanOrEqual(400);
      expect(await statusOf(key)).toBe("needs_review");
      expect((await patch(key, { ready_to_close: true })).status).toBe(200);
      expect((await agentPatch(key, { status: "done", evidence: EVIDENCE })).status).toBe(200);
      expect(await statusOf(key)).toBe("done");
    } finally {
      if (prev === undefined) delete process.env.WORK_BOARD_AGENT_TOKEN_SHA256;
      else process.env.WORK_BOARD_AGENT_TOKEN_SHA256 = prev;
    }
  });

  it("@CORE-388 AC5 the agent reopens only what it closed (ready-to-close), back to Needs Review", async () => {
    const prev = process.env.WORK_BOARD_AGENT_TOKEN_SHA256;
    process.env.WORK_BOARD_AGENT_TOKEN_SHA256 = createHash("sha256").update(AGENT_TOKEN).digest("hex");
    try {
      const closed = await staged({ labels: ["ready-to-close"] });
      await patch(closed, { status: "done", evidence: EVIDENCE });
      expect((await agentPatch(closed, { status: "needs_review" })).status).toBe(200);
      expect(await statusOf(closed)).toBe("needs_review");
      const plain = await staged();
      await getDb().query("UPDATE platform.work_item SET status = 'done' WHERE team_key = $1 AND number = $2", [TEAM, Number(plain.split("-")[1])]);
      expect((await agentPatch(plain, { status: "needs_review" })).status).toBeGreaterThanOrEqual(400);
      expect(await statusOf(plain)).toBe("done");
    } finally {
      if (prev === undefined) delete process.env.WORK_BOARD_AGENT_TOKEN_SHA256;
      else process.env.WORK_BOARD_AGENT_TOKEN_SHA256 = prev;
    }
  });

  it("@CORE-454 AC5 the agent returns a Needs Review card to Backlog and nothing else leaves Needs Review", async () => {
    const prev = process.env.WORK_BOARD_AGENT_TOKEN_SHA256;
    process.env.WORK_BOARD_AGENT_TOKEN_SHA256 = createHash("sha256").update(AGENT_TOKEN).digest("hex");
    try {
      const key = await staged();
      expect((await agentPatch(key, { status: "done", evidence: EVIDENCE })).status).toBeGreaterThanOrEqual(400);
      expect(await statusOf(key)).toBe("needs_review");
      expect((await agentPatch(key, { status: "backlog" })).status).toBe(200);
      expect(await statusOf(key)).toBe("backlog");
      const done = await staged();
      await getDb().query("UPDATE platform.work_item SET status = 'done' WHERE team_key = $1 AND number = $2", [TEAM, Number(done.split("-")[1])]);
      expect((await agentPatch(done, { status: "backlog" })).status).toBeGreaterThanOrEqual(400);
      expect(await statusOf(done)).toBe("done");
    } finally {
      if (prev === undefined) delete process.env.WORK_BOARD_AGENT_TOKEN_SHA256;
      else process.env.WORK_BOARD_AGENT_TOKEN_SHA256 = prev;
    }
  });

  it("@CORE-388 AC3 a session still cannot close from Building", async () => {
    const created = await request(app).post(`${BASE}/items`).set("X-Session-Token", token).send({ team: TEAM, title: `Building ${SUFFIX}`, ...FIELDS });
    const res = await patch(created.body.item.key, { status: "done", evidence: EVIDENCE });
    expect(res.status).toBeGreaterThanOrEqual(400);
  });
});
