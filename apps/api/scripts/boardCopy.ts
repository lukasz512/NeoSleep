/**
 * Work board copy (CORE-350): replaces the board tables of the target database with the source's.
 *
 * The live board sat in the old database; prod held a stale snapshot. This moves ids, keys, event
 * history, labels and attachment rows one way, in one transaction on the target, then fixes the
 * event sequence and the per-team counters. Session tokens are NOT copied: they are hashes tied
 * to the old API, and prod gets its own.
 */
import pg from "pg";

const SCHEMA = "platform";
/** Parent tables first: the replace deletes in reverse order and inserts in this order. */
export const BOARD_TABLES = ["work_team", "work_label", "work_item", "work_item_event", "work_item_attachment"] as const;
type BoardTable = (typeof BOARD_TABLES)[number];

export interface BoardCopyOptions {
  sourceUrl: string;
  targetUrl: string;
  /** Roll back at the end and only report. */
  dryRun?: boolean;
  /** Called once per attachment row, after the commit. Skipped when absent. */
  copyStorageObject?: (bucket: string, path: string) => Promise<void>;
}

export interface BoardCopyReport {
  tables: Record<string, number>;
  /** Highest key number per team on the target after the copy. */
  maxNumber: Record<string, number>;
  /** next_number per team on the target after the copy. */
  nextNumber: Record<string, number>;
  storageObjects: number;
  committed: boolean;
}

export const ATTACHMENT_BUCKET = "partner-documents";

const q = (name: string) => `"${name.replace(/"/g, '""')}"`;
const tbl = (name: string) => `${SCHEMA}.${q(name)}`;

async function writableColumns(c: pg.Client, table: string): Promise<string[]> {
  const res = await c.query(
    `select column_name from information_schema.columns
      where table_schema = $1 and table_name = $2 and is_generated = 'NEVER' and generation_expression is null
      order by ordinal_position`,
    [SCHEMA, table],
  );
  return res.rows.map((r: { column_name: string }) => r.column_name);
}

async function counts(c: pg.Client): Promise<Record<string, number>> {
  const out: Record<string, number> = {};
  for (const t of BOARD_TABLES) out[t] = Number((await c.query(`select count(*) n from ${tbl(t)}`)).rows[0].n);
  return out;
}

async function teamMax(c: pg.Client): Promise<Record<string, number>> {
  const res = await c.query(`select team_key, max(number)::int m from ${tbl("work_item")} group by 1`);
  return Object.fromEntries(res.rows.map((r: { team_key: string; m: number }) => [r.team_key, r.m]));
}

export async function boardCopy(opts: BoardCopyOptions): Promise<BoardCopyReport> {
  if (opts.sourceUrl === opts.targetUrl) throw new Error("source and target are the same database");
  const src = new pg.Client({ connectionString: opts.sourceUrl });
  const dst = new pg.Client({ connectionString: opts.targetUrl });
  await src.connect();
  await dst.connect();
  try {
    return await run(src, dst, opts);
  } finally {
    await src.end();
    await dst.end();
  }
}

async function run(src: pg.Client, dst: pg.Client, opts: BoardCopyOptions): Promise<BoardCopyReport> {
  // Read a consistent snapshot of the source.
  await src.query("begin isolation level repeatable read read only");
  const srcCounts = await counts(src);
  const srcMax = await teamMax(src);
  const srcNext = Object.fromEntries(
    (await src.query(`select key, next_number from ${tbl("work_team")}`)).rows.map((r: { key: string; next_number: number }) => [r.key, r.next_number]),
  );

  await dst.query("begin");
  try {
    // Companies differ between databases: remap work_team.company_id by slug, or null it.
    const srcCompanies = new Map<string, string>(
      (await src.query(`select id::text, slug from ${SCHEMA}.companies`)).rows.map((r: { id: string; slug: string }) => [r.id, r.slug]),
    );
    const dstCompanies = new Map<string, string>(
      (await dst.query(`select slug, id::text from ${SCHEMA}.companies`)).rows.map((r: { slug: string; id: string }) => [r.slug, r.id]),
    );

    // Replace: children first. The event trigger only blocks UPDATE, so DELETE is allowed.
    for (const t of [...BOARD_TABLES].reverse()) await dst.query(`delete from ${tbl(t)}`);

    await dst.query("set local session_replication_role = replica");
    for (const t of BOARD_TABLES) {
      const srcCols = new Set(await writableColumns(src, t));
      const cols = (await writableColumns(dst, t)).filter((c) => srcCols.has(c));
      const missing = [...srcCols].filter((c) => !cols.includes(c));
      if (missing.length > 0) throw new Error(`${t}: target has no column(s) ${missing.join(", ")}`);
      const list = cols.map(q).join(", ");
      const rows = (await src.query(`select to_jsonb(t) j from ${tbl(t)} t`)).rows.map((r: { j: Record<string, unknown> }) => r.j);
      if (t === "work_team") {
        for (const row of rows) {
          const slug = row.company_id == null ? undefined : srcCompanies.get(String(row.company_id));
          row.company_id = slug ? (dstCompanies.get(slug) ?? null) : null;
        }
      }
      if (rows.length === 0) continue;
      await dst.query(
        `insert into ${tbl(t)} (${list}) select ${list} from jsonb_populate_recordset(null::${tbl(t)}, $1::jsonb)`,
        [JSON.stringify(rows)],
      );
    }
    await dst.query("set local session_replication_role = origin");

    // Sequence and counters. next_number must be above every key, and never lower than the source.
    await dst.query(
      `select setval(pg_get_serial_sequence('${SCHEMA}.work_item_event', 'id'),
                     greatest((select coalesce(max(id), 0) from ${tbl("work_item_event")}), 1),
                     (select count(*) > 0 from ${tbl("work_item_event")}))`,
    );
    await dst.query(
      `update ${tbl("work_team")} t set next_number = greatest(
         t.next_number,
         coalesce((select max(i.number) + 1 from ${tbl("work_item")} i where i.team_key = t.key), 1))`,
    );
    for (const [key, n] of Object.entries(srcNext)) {
      await dst.query(`update ${tbl("work_team")} set next_number = greatest(next_number, $2) where key = $1`, [key, n]);
    }

    // Verify before commit.
    const dstCounts = await counts(dst);
    for (const t of BOARD_TABLES) {
      if (dstCounts[t] !== srcCounts[t]) throw new Error(`${t}: copied ${dstCounts[t]} rows, source has ${srcCounts[t]}`);
    }
    const dstMax = await teamMax(dst);
    const nextNumber = Object.fromEntries(
      (await dst.query(`select key, next_number from ${tbl("work_team")}`)).rows.map((r: { key: string; next_number: number }) => [r.key, r.next_number]),
    );
    for (const [team, max] of Object.entries(srcMax)) {
      if (dstMax[team] !== max) throw new Error(`team ${team}: max key ${dstMax[team]} on target, ${max} on source`);
      if ((nextNumber[team] ?? 0) <= max) throw new Error(`team ${team}: next_number ${nextNumber[team]} is not above max key ${max}`);
    }

    const attachments = (await dst.query(`select path from ${tbl("work_item_attachment")}`)).rows.map((r: { path: string }) => r.path);

    if (opts.dryRun) {
      await dst.query("rollback");
      return { tables: dstCounts, maxNumber: dstMax, nextNumber, storageObjects: 0, committed: false };
    }
    await dst.query("commit");
    let storageObjects = 0;
    if (opts.copyStorageObject) {
      for (const path of attachments) {
        await opts.copyStorageObject(ATTACHMENT_BUCKET, path);
        storageObjects++;
      }
    }
    return { tables: dstCounts, maxNumber: dstMax, nextNumber, storageObjects, committed: true };
  } catch (err) {
    await dst.query("rollback").catch(() => undefined);
    throw err;
  } finally {
    await src.query("rollback").catch(() => undefined);
  }
}

export type { BoardTable };
