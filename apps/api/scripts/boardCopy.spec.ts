import { describe, it, expect, beforeAll, afterAll } from "vitest";
import pg from "pg";
import { runMigrations } from "../src/db/migrations.js";
import { boardCopy } from "./boardCopy.js";

const BASE = process.env.DATABASE_URL ?? "";
const SUFFIX = `${process.pid}`;
const SRC_DB = `board_src_${SUFFIX}`;
const DST_DB = `board_dst_${SUFFIX}`;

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

let eventIds: number[] = [];

async function seedSource(url: string): Promise<void> {
  await admin(async (c) => {
    await c.query(`delete from platform.work_item_attachment`);
    await c.query(`delete from platform.work_item_event`);
    await c.query(`delete from platform.work_item`);
    for (let n = 1; n <= 5; n++) {
      const item = await c.query<{ id: string }>(
        `insert into platform.work_item (team_key, number, title, status, labels)
         values ('CORE', $1, $2, 'building', '{board}') returning id`,
        [n * 10, `Item ${n}`],
      );
      const id = item.rows[0].id;
      for (const [kind, actor, kindOf] of [
        ["created", "lukasz", "human"],
        ["comment", "worker", "agent"],
      ]) {
        const ev = await c.query<{ id: string }>(
          `insert into platform.work_item_event (item_id, kind, body, actor, actor_kind)
           values ($1, $2, $3, $4, $5) returning id`,
          [id, kind, `${kind} on ${n}`, actor, kindOf],
        );
        eventIds.push(Number(ev.rows[0].id));
      }
      if (n === 1) {
        await c.query(
          `insert into platform.work_item_attachment (item_id, event_id, path, filename, mime_type, size_bytes)
           values ($1, $2, 'board/shot-1.png', 'shot-1.png', 'image/png', 100)`,
          [id, eventIds[eventIds.length - 1]],
        );
      }
    }
    await c.query(`update platform.work_team set next_number = 51 where key = 'CORE'`);
  }, url);
}

describe("boardCopy", () => {
  beforeAll(async () => {
    await admin((c) => c.query(`create database ${SRC_DB}`));
    await admin((c) => c.query(`create database ${DST_DB}`));
    await migrate(urlFor(SRC_DB));
    await migrate(urlFor(DST_DB));
    await seedSource(urlFor(SRC_DB));
    // The target holds a stale snapshot with a clashing key and a different event.
    await admin(async (c) => {
      await c.query(`delete from platform.work_item_attachment`);
      await c.query(`delete from platform.work_item_event`);
      await c.query(`delete from platform.work_item`);
      const item = await c.query<{ id: string }>(
        `insert into platform.work_item (team_key, number, title) values ('CORE', 10, 'Stale snapshot') returning id`,
      );
      await c.query(
        `insert into platform.work_item_event (item_id, kind, actor_kind) values ($1, 'created', 'import')`,
        [item.rows[0].id],
      );
    }, urlFor(DST_DB));
  }, 180_000);

  afterAll(async () => {
    await admin((c) => c.query(`drop database if exists ${SRC_DB} with (force)`));
    await admin((c) => c.query(`drop database if exists ${DST_DB} with (force)`));
  }, 60_000);

  it("@CORE-350 AC1 dry run reports the copy and leaves the target untouched", async () => {
    const report = await boardCopy({ sourceUrl: urlFor(SRC_DB), targetUrl: urlFor(DST_DB), dryRun: true });
    expect(report.committed).toBe(false);
    expect(report.tables.work_item).toBe(5);
    const stale = await admin((c) => c.query(`select title from platform.work_item`), urlFor(DST_DB));
    expect(stale.rows.map((r) => r.title)).toEqual(["Stale snapshot"]);
  });

  it("@CORE-350 AC1 @CORE-350 AC3 @CORE-350 AC4 replaces the snapshot with identical rows, history and attachments", async () => {
    const stored: string[] = [];
    const report = await boardCopy({
      sourceUrl: urlFor(SRC_DB),
      targetUrl: urlFor(DST_DB),
      copyStorageObject: async (bucket, path) => {
        stored.push(`${bucket}/${path}`);
      },
    });
    expect(report.committed).toBe(true);
    expect(report.tables).toMatchObject({ work_item: 5, work_item_event: 10, work_item_attachment: 1 });
    expect(stored).toEqual(["partner-documents/board/shot-1.png"]);

    const dump = (url: string) =>
      admin(async (c) => {
        const items = await c.query(`select id, team_key, number, title, status, labels from platform.work_item order by team_key, number`);
        const events = await c.query(
          `select id, item_id, kind, body, actor, actor_kind, created_at from platform.work_item_event order by id`,
        );
        const att = await c.query(`select id, item_id, event_id, path, filename from platform.work_item_attachment`);
        return { items: items.rows, events: events.rows, att: att.rows };
      }, url);
    expect(await dump(urlFor(DST_DB))).toEqual(await dump(urlFor(SRC_DB)));
  });

  it("@CORE-350 AC1 each team counter lands above its highest key and the event sequence continues", async () => {
    const teams = await admin(
      (c) =>
        c.query<{ key: string; next_number: number; m: number | null }>(
          `select t.key, t.next_number, (select max(number) from platform.work_item i where i.team_key = t.key)::int m
             from platform.work_team t`,
        ),
      urlFor(DST_DB),
    );
    for (const t of teams.rows) if (t.m != null) expect(t.next_number).toBeGreaterThan(t.m);
    expect(teams.rows.find((t) => t.key === "CORE")?.next_number).toBeGreaterThanOrEqual(51);

    const next = await admin(
      (c) =>
        c.query<{ id: string }>(
          `insert into platform.work_item_event (item_id, kind, actor_kind)
           select id, 'comment', 'human' from platform.work_item limit 1 returning id`,
        ),
      urlFor(DST_DB),
    );
    expect(Number(next.rows[0].id)).toBeGreaterThan(Math.max(...eventIds));
  });

  it("@CORE-350 AC1 refuses to copy a database onto itself", async () => {
    await expect(boardCopy({ sourceUrl: urlFor(SRC_DB), targetUrl: urlFor(SRC_DB) })).rejects.toThrow(/same database/);
  });
});
