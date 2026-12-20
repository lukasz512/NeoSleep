import { describe, it, expect, beforeAll, afterAll } from "vitest";
import pg from "pg";
import { execFile } from "node:child_process";
import { promisify } from "node:util";
import { mkdtempSync, readFileSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { runMigrations } from "../src/db/migrations.js";
import { boardDump, DUMP_TABLES } from "./boardDump.js";

const run = promisify(execFile);
const BASE = process.env.DATABASE_URL ?? "";
const SUFFIX = `${process.pid}`;
const SRC_DB = `dump_src_${SUFFIX}`;
const DST_DB = `dump_dst_${SUFFIX}`;
let dir = "";

function urlFor(db: string): string {
  const u = new URL(BASE);
  u.pathname = `/${db}`;
  return u.toString();
}

async function admin<T>(fn: (c: pg.Client) => Promise<T>, url = BASE): Promise<T> {
  const c = new pg.Client({ connectionString: url });
  await c.connect();
  try {
    return await fn(c);
  } finally {
    await c.end();
  }
}

async function migrate(url: string): Promise<void> {
  const saved = process.env.DATABASE_URL;
  process.env.DATABASE_URL = url;
  try {
    await runMigrations();
  } finally {
    process.env.DATABASE_URL = saved;
  }
}

const counts = (url: string) =>
  admin(async (c) => {
    const out: Record<string, number> = {};
    for (const t of DUMP_TABLES) {
      const r = await c.query<{ n: number }>(`select count(*)::int n from platform.${t}`);
      out[t] = r.rows[0].n;
    }
    return out;
  }, url);

describe("boardDump", () => {
  beforeAll(async () => {
    dir = mkdtempSync(join(tmpdir(), "board-dump-"));
    await admin((c) => c.query(`create database ${SRC_DB}`));
    await admin((c) => c.query(`create database ${DST_DB}`));
    await migrate(urlFor(SRC_DB));
    await migrate(urlFor(DST_DB));
    await admin(async (c) => {
      await c.query(`delete from platform.work_item_attachment`);
      await c.query(`delete from platform.work_item_event`);
      await c.query(`delete from platform.work_item`);
      for (let n = 1; n <= 4; n++) {
        const item = await c.query<{ id: string }>(
          `insert into platform.work_item (team_key, number, title) values ('CORE', $1, $2) returning id`,
          [n, `Dump item ${n}`],
        );
        await c.query(`insert into platform.work_item_event (item_id, kind, actor_kind) values ($1, 'created', 'human')`, [
          item.rows[0].id,
        ]);
      }
      await c.query(`update platform.work_team set next_number = 5 where key = 'CORE'`);
    }, urlFor(SRC_DB));
  }, 180_000);

  afterAll(async () => {
    rmSync(dir, { recursive: true, force: true });
    await admin((c) => c.query(`drop database if exists ${SRC_DB} with (force)`));
    await admin((c) => c.query(`drop database if exists ${DST_DB} with (force)`));
  }, 60_000);

  it("@CORE-350 AC7 a rollback dump restores into a scratch database with the same counts and keys", async () => {
    const file = join(dir, "board.sql");
    await boardDump(urlFor(SRC_DB), file);
    expect(readFileSync(file, "utf8")).not.toMatch(/work_session_token/);

    await admin(
      (c) =>
        c.query(
          `truncate platform.work_item_attachment, platform.work_item_event, platform.work_item, platform.work_label, platform.work_team cascade`,
        ),
      urlFor(DST_DB),
    );
    await run("psql", ["-v", "ON_ERROR_STOP=1", "-q", "-f", file, urlFor(DST_DB)]);

    expect(await counts(urlFor(DST_DB))).toEqual(await counts(urlFor(SRC_DB)));
    const keys = await admin((c) => c.query(`select team_key, number from platform.work_item order by 1, 2`), urlFor(DST_DB));
    expect(keys.rows.map((r) => `${r.team_key}-${r.number}`)).toEqual(["CORE-1", "CORE-2", "CORE-3", "CORE-4"]);
    const team = await admin((c) => c.query(`select next_number from platform.work_team where key = 'CORE'`), urlFor(DST_DB));
    expect(team.rows[0].next_number).toBe(5);
  }, 60_000);
});
