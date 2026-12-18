/**
 * Curated copy (CORE-189): copies a hand-picked slice of one neosleep schema into another database.
 *
 * Seeds are patients, practitioners and users (plus their identities and organizations). Every
 * table is then walked downwards through its foreign keys, so nothing that hangs off a selected
 * row is forgotten. Territory ids are remapped by territory code, because every database
 * generates its own UUIDs for the seeded territories.
 *
 * The whole write runs in one transaction with FK triggers off (session_replication_role =
 * replica) and ends with an orphan-FK check, so a bad selection rolls back instead of leaving
 * dangling references.
 */
import pg from "pg";

const SCHEMA = "neosleep";

/** Roots of the identity model. Never reached through a walk, only seeded explicitly. */
const SEED_TABLES = new Set(["identities", "users", "patient", "practitioner", "organization"]);

/** Operational noise that must not travel with a person. */
const SKIP_TABLES = new Set([
  "remember_me_tokens",
  "password_reset_tokens",
  "invite_tokens",
  "email_send",
  "notification",
  "notification_delivery",
  "push_subscription",
  "lead",
  "sync_queue",
  "kpi_snapshot",
]);

/** Tables whose target rows are replaced wholesale (the target migration seeds a few placeholder rows). */
const REPLACE_TABLES = ["user_roles", "users", "identities"];

/** Polymorphic tables: (entity_type, entity_id) points at any selected root. */
const POLYMORPHIC_TABLES = ["consent", "file_attachment", "audit_log", "note"];

/** History tables: a reference to something that was not selected is nulled (when allowed) instead of dropping the row. */
const SOFT_REF_TABLES = new Set(["audit_log", "note"]);

export interface Selection {
  patientIds: string[];
  practitionerIds: string[];
  userEmails: string[];
  /** Exact-email corrections applied on the target after the copy. */
  emailFixes?: { from: string; to: string }[];
  /** platform.users rows to copy, matched by email. */
  platformUserEmails?: string[];
}

export interface CopyReport {
  tables: Record<string, number>;
  platformUsers: number;
  storageObjects: number;
  orphans: string[];
  committed: boolean;
}

export interface CopyOptions {
  sourceUrl: string;
  targetUrl: string;
  selection: Selection;
  /** Roll back at the end and only report. */
  dryRun?: boolean;
  /** Called once per file_attachment row that points into Storage. Skipped when absent. */
  copyStorageObject?: (bucket: string, path: string) => Promise<void>;
}

interface Fk {
  child: string;
  col: string;
  parent: string;
  pcol: string;
}

type Row = Record<string, unknown>;

const q = (name: string) => `"${name.replace(/"/g, '""')}"`;
const tbl = (name: string) => `${SCHEMA}.${q(name)}`;

async function loadFks(c: pg.Client): Promise<Fk[]> {
  const res = await c.query(
    `select cc.relname child, ca.attname col, pc.relname parent, pa.attname pcol
       from pg_constraint k
       join pg_class cc on cc.oid = k.conrelid
       join pg_class pc on pc.oid = k.confrelid
       join pg_namespace n on n.oid = cc.relnamespace
       join pg_namespace pn on pn.oid = pc.relnamespace
       join pg_attribute ca on ca.attrelid = k.conrelid and ca.attnum = k.conkey[1]
       join pg_attribute pa on pa.attrelid = k.confrelid and pa.attnum = k.confkey[1]
      where k.contype = 'f' and n.nspname = $1 and pn.nspname = $1 and array_length(k.conkey, 1) = 1`,
    [SCHEMA],
  );
  return res.rows as Fk[];
}

async function loadPks(c: pg.Client): Promise<Map<string, string>> {
  const res = await c.query(
    `select cl.relname t, a.attname col
       from pg_index i
       join pg_class cl on cl.oid = i.indrelid
       join pg_namespace n on n.oid = cl.relnamespace
       join pg_attribute a on a.attrelid = i.indrelid and a.attnum = i.indkey[0]
      where i.indisprimary and n.nspname = $1 and i.indnatts = 1`,
    [SCHEMA],
  );
  return new Map(res.rows.map((r: { t: string; col: string }) => [r.t, r.col]));
}

async function fetchWhere(c: pg.Client, table: string, col: string, values: string[]): Promise<Row[]> {
  if (values.length === 0) return [];
  const res = await c.query(`select to_jsonb(t) j from ${tbl(table)} t where t.${q(col)}::text = any($1::text[])`, [values]);
  return res.rows.map((r: { j: Row }) => r.j);
}

export async function curatedCopy(opts: CopyOptions): Promise<CopyReport> {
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

async function run(src: pg.Client, dst: pg.Client, opts: CopyOptions): Promise<CopyReport> {
  const { selection } = opts;
  const fks = await loadFks(src);
  const pks = await loadPks(src);

  // table -> (row key -> row)
  const picked = new Map<string, Map<string, Row>>();
  const keyOf = (table: string, row: Row): string => {
    const pk = pks.get(table);
    return pk ? String(row[pk]) : JSON.stringify(row);
  };
  const add = (table: string, rows: Row[]): number => {
    let bucket = picked.get(table);
    if (!bucket) picked.set(table, (bucket = new Map()));
    let added = 0;
    for (const row of rows) {
      const k = keyOf(table, row);
      if (!bucket.has(k)) {
        bucket.set(k, row);
        added++;
      }
    }
    return added;
  };
  const valuesOf = (table: string, col: string): string[] =>
    [...(picked.get(table)?.values() ?? [])].map((r) => r[col]).filter((v) => v != null).map(String);

  // --- seeds
  add("patient", await fetchWhere(src, "patient", "id", selection.patientIds));
  add("practitioner", await fetchWhere(src, "practitioner", "id", selection.practitionerIds));
  const userIdentities = await src.query(
    `select u.identity_id from ${tbl("users")} u join ${tbl("identities")} i on i.id = u.identity_id where i.email = any($1::text[])`,
    [selection.userEmails],
  );
  const userIdentityIds = userIdentities.rows.map((r: { identity_id: string }) => r.identity_id);
  add("users", await fetchWhere(src, "users", "identity_id", userIdentityIds));
  const missingUsers = selection.userEmails.length - userIdentityIds.length;
  if (missingUsers !== 0) throw new Error(`${missingUsers} selected user email(s) not found in the source`);
  if (valuesOf("patient", "id").length !== selection.patientIds.length) throw new Error("a selected patient is missing in the source");
  if (valuesOf("practitioner", "id").length !== selection.practitionerIds.length) throw new Error("a selected practitioner is missing in the source");
  add(
    "identities",
    await fetchWhere(src, "identities", "id", [...valuesOf("patient", "identity_id"), ...valuesOf("practitioner", "identity_id"), ...valuesOf("users", "identity_id")]),
  );
  add("organization", await fetchWhere(src, "organization", "id", valuesOf("practitioner", "organization_id")));

  // --- walk downwards until stable
  const tableNames = new Set(fks.map((f) => f.child).concat(fks.map((f) => f.parent)));
  for (let changed = true; changed; ) {
    changed = false;
    for (const fk of fks) {
      if (SEED_TABLES.has(fk.child) || SKIP_TABLES.has(fk.child)) continue;
      const values = valuesOf(fk.parent, fk.pcol);
      if (values.length === 0) continue;
      if (add(fk.child, await fetchWhere(src, fk.child, fk.col, values)) > 0) changed = true;
    }
    const entityIds = ["patient", "practitioner", "users", "identities", "organization"].flatMap((t) => valuesOf(t, pks.get(t) ?? "id"));
    for (const t of POLYMORPHIC_TABLES) {
      if (!tableNames.has(t) && !pks.has(t)) continue;
      if (add(t, await fetchWhere(src, t, "entity_id", entityIds)) > 0) changed = true;
    }
  }

  // --- prune rows that also hang off something we did not select (e.g. an appointment of a selected
  // organization that belongs to another patient), then repeat because pruning orphans their children.
  const pruned: Record<string, number> = {};
  const nullable = new Set<string>(
    (
      await src.query(
        `select table_name || '.' || column_name as k from information_schema.columns where table_schema = $1 and is_nullable = 'YES'`,
        [SCHEMA],
      )
    ).rows.map((r: { k: string }) => r.k),
  );
  for (let changed = true; changed; ) {
    changed = false;
    for (const fk of fks) {
      const bucket = picked.get(fk.child);
      const parentRows = picked.get(fk.parent);
      if (!bucket || !parentRows || SEED_TABLES.has(fk.child) || fk.parent === "territory") continue;
      const keep = new Set(valuesOf(fk.parent, fk.pcol));
      for (const [k, row] of [...bucket]) {
        const v = row[fk.col];
        if (v != null && !keep.has(String(v))) {
          if (SOFT_REF_TABLES.has(fk.child) && nullable.has(`${fk.child}.${fk.col}`)) {
            row[fk.col] = null;
            continue;
          }
          bucket.delete(k);
          pruned[fk.child] = (pruned[fk.child] ?? 0) + 1;
          changed = true;
        }
      }
    }
  }

  // --- territory remap by code
  const srcTerr = new Map<string, string>(
    (await src.query(`select id::text, code from ${tbl("territory")}`)).rows.map((r: { id: string; code: string }) => [r.id, r.code]),
  );
  const dstTerr = new Map<string, string>(
    (await dst.query(`select code, id::text from ${tbl("territory")}`)).rows.map((r: { id: string; code: string }) => [r.code, r.id]),
  );
  for (const fk of fks.filter((f) => f.parent === "territory")) {
    for (const row of picked.get(fk.child)?.values() ?? []) {
      const id = row[fk.col];
      if (id == null) continue;
      const code = srcTerr.get(String(id));
      const mapped = code ? dstTerr.get(code) : undefined;
      if (!mapped) throw new Error(`territory ${String(id)} (code ${code ?? "?"}) used by ${fk.child}.${fk.col} has no match in the target`);
      row[fk.col] = mapped;
    }
  }

  // --- write
  const report: CopyReport = { tables: {}, platformUsers: 0, storageObjects: 0, orphans: [], committed: false };
  await dst.query("begin");
  try {
    await dst.query("set local session_replication_role = replica");

    for (const t of REPLACE_TABLES) {
      if (picked.has(t)) await dst.query(`delete from ${tbl(t)}`);
    }

    for (const [table, rows] of picked) {
      if (rows.size === 0) continue;
      const existing = Number((await dst.query(`select count(*) c from ${tbl(table)}`)).rows[0].c);
      if (existing > 0) throw new Error(`target table ${table} already holds ${existing} row(s); refusing to merge`);
      // Generated columns cannot take explicit values, so they are left out and recomputed by the target.
      const cols = (
        await dst.query(
          `select column_name from information_schema.columns
            where table_schema = $1 and table_name = $2 and is_generated = 'NEVER' and coalesce(identity_generation, '') <> 'ALWAYS'
            order by ordinal_position`,
          [SCHEMA, table],
        )
      ).rows.map((r: { column_name: string }) => q(r.column_name));
      const list = cols.join(", ");
      await dst.query(`insert into ${tbl(table)} (${list}) select ${list} from jsonb_populate_recordset(null::${tbl(table)}, $1::jsonb) r`, [
        JSON.stringify([...rows.values()]),
      ]);
      report.tables[table] = rows.size;
    }

    for (const fix of selection.emailFixes ?? []) {
      await dst.query(`update ${tbl("identities")} set email = $2 where email = $1`, [fix.from, fix.to]);
    }

    if (selection.platformUserEmails?.length) {
      const rows = (await src.query(`select to_jsonb(u) j from platform.users u where u.email = any($1::text[])`, [selection.platformUserEmails])).rows.map(
        (r: { j: Row }) => r.j,
      );
      for (const row of rows) {
        const have = await dst.query(`select 1 from platform.users where email = $1`, [row.email]);
        if (have.rowCount) continue;
        await dst.query(`insert into platform.users select r.* from jsonb_populate_record(null::platform.users, $1::jsonb) r`, [JSON.stringify(row)]);
        report.platformUsers++;
      }
    }

    // --- orphan check over every single-column FK of every table we wrote to
    for (const fk of fks.filter((f) => report.tables[f.child])) {
      const res = await dst.query(
        `select count(*) c from ${tbl(fk.child)} c where c.${q(fk.col)} is not null
           and not exists (select 1 from ${tbl(fk.parent)} p where p.${q(fk.pcol)} = c.${q(fk.col)})`,
      );
      const n = Number(res.rows[0].c);
      if (n > 0) report.orphans.push(`${fk.child}.${fk.col} -> ${fk.parent}: ${n}`);
    }
    if (report.orphans.length > 0) throw new Error(`orphan references after copy:\n${report.orphans.join("\n")}`);

    if (opts.dryRun) {
      await dst.query("rollback");
    } else {
      await dst.query("commit");
      report.committed = true;
    }
  } catch (err) {
    await dst.query("rollback");
    throw err;
  }

  // Storage goes last: the DB commit is the point of no return, blobs are idempotent uploads.
  if (!opts.dryRun && opts.copyStorageObject) {
    for (const row of picked.get("file_attachment")?.values() ?? []) {
      if (typeof row.bucket === "string" && typeof row.path === "string") {
        await opts.copyStorageObject(row.bucket, row.path);
        report.storageObjects++;
      }
    }
  }
  return report;
}
