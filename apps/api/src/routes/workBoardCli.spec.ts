import { describe, it, expect, afterAll, beforeAll } from "vitest";
import request from "supertest";
import bcrypt from "bcrypt";
import type { Server } from "node:http";
import type { AddressInfo } from "node:net";
import { fileURLToPath } from "node:url";
import { app } from "../server.js";
import { getDb, withTenant, insertStaffUser } from "../db.js";
import { signAuthToken } from "../utils/jwt.js";

/**
 * CORE-350 AC2: the real `pnpm board` CLI code (infrastructure/scripts/board.mjs) creates, comments
 * on and moves a ticket through the real API with a session token, the way it does against prod.
 */
const TENANT_SLUG = process.env.DEFAULT_TENANT_SLUG ?? "test";
const SUFFIX = `${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;
const TEAM = `C${Math.random().toString(36).slice(2, 8).toUpperCase().replace(/[^A-Z0-9]/g, "X")}`;
const BASE = "/api/v1/platform/work";
const BOARD_CLI = fileURLToPath(new URL("../../../../infrastructure/scripts/board.mjs", import.meta.url));
const BODY = "## Problem\nThe board must work on prod.\n\n## Change\n- CLI hits the prod API\n\n## Done when\n- A test proves it";

type Run = (argv: string[], opts: { config: Record<string, string>; log: (line: string) => void }) => Promise<{ key: string; status: string } | null>;

describe("board CLI against the API (CORE-350)", () => {
  let server: Server;
  let token: string;
  let apiUrl: string;
  let run: Run;

  beforeAll(async () => {
    const email = `qa-cli-${SUFFIX}@neosleepcare.com`;
    let admin = "";
    await withTenant(TENANT_SLUG, async (client) => {
      const hash = await bcrypt.hash("irrelevant-not-logged-in-with", 4);
      const user = await insertStaffUser(client, email, "QA", "Board CLI", "admin", hash, false);
      admin = `Bearer ${signAuthToken({ id: user!.id, email, role: "admin", token_version: 0 })}`;
    });
    await getDb().query(`INSERT INTO platform.users (email, name, role, is_active) VALUES ($1, 'QA Board CLI', 'owner', true)`, [email]);
    await getDb().query(`INSERT INTO platform.work_team (key, name, kind, sort_order) VALUES ($1, 'QA cli', 'client', 999)`, [TEAM]);
    const issued = await request(app).post(`${BASE}/session-tokens`).set("Authorization", admin).send({ name: `QA cli ${SUFFIX}` });
    token = issued.body.token;
    server = app.listen(0, "127.0.0.1");
    await new Promise<void>((resolve) => server.once("listening", resolve));
    apiUrl = `http://127.0.0.1:${(server.address() as AddressInfo).port}`;
    run = ((await import(/* @vite-ignore */ BOARD_CLI)) as { run: Run }).run;
  }, 60_000);

  afterAll(async () => {
    server?.close();
    await getDb().query("DELETE FROM platform.work_item WHERE team_key = $1", [TEAM]);
    await getDb().query("DELETE FROM platform.work_team WHERE key = $1", [TEAM]);
    await getDb().query("DELETE FROM platform.work_session_token WHERE name LIKE $1", [`%${SUFFIX}`]);
    await getDb().query("DELETE FROM platform.users WHERE lower(email) = $1", [`qa-cli-${SUFFIX}@neosleepcare.com`]);
  });

  it("@CORE-350 AC2 pnpm board create, comment and move work with a session token", async () => {
    const config = { apiUrl, token, boardUrl: `${apiUrl}/platform/board` };
    const log = () => undefined;
    const item = await run(["create", "--team", TEAM, "--title", `CLI check ${SUFFIX}`, "--body", BODY], { config, log });
    expect(item?.key).toMatch(new RegExp(`^${TEAM}-\\d+$`));
    const key = item!.key;

    await run(["comment", key, "hello from the CLI"], { config, log });
    const moved = await run(["move", key, "building"], { config, log });
    expect(moved?.status).toBe("building");

    const events = await getDb().query<{ kind: string }>(
      `SELECT e.kind FROM platform.work_item_event e JOIN platform.work_item i ON i.id = e.item_id WHERE i.team_key = $1 ORDER BY e.id`,
      [TEAM],
    );
    expect(events.rows.map((r) => r.kind)).toEqual(expect.arrayContaining(["created", "comment"]));
  });
});
