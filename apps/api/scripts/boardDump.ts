/**
 * Rollback dump of the work board tables (CORE-350, AC7).
 *
 *   tsx --env-file=../../.env scripts/boardDump.ts <out.sql>
 *
 * Dumps the board tables of DATABASE_URL (data only, as INSERTs in column-named form, so it
 * restores into any database that already has the platform schema). Session tokens are skipped:
 * they are hashes of live credentials.
 */
import { execFile } from "node:child_process";
import { promisify } from "node:util";
import { readFile, writeFile } from "node:fs/promises";

const run = promisify(execFile);

export const DUMP_TABLES = ["work_team", "work_label", "work_item", "work_item_event", "work_item_attachment"] as const;

export async function boardDump(databaseUrl: string, outFile: string): Promise<void> {
  const args = [
    "--data-only",
    "--inserts",
    "--column-inserts",
    "--no-owner",
    "--disable-triggers",
    "--file",
    outFile,
    ...DUMP_TABLES.flatMap((t) => ["--table", `platform.${t}`]),
    databaseUrl,
  ];
  await run("pg_dump", args);
  // A newer pg_dump emits settings an older server rejects; the restore must work on both.
  const sql = await readFile(outFile, "utf8");
  await writeFile(outFile, sql.replace(/^SET transaction_timeout = .*\n/gm, ""));
}

if (process.argv[1]?.endsWith("boardDump.ts")) {
  const out = process.argv[2];
  const url = process.env.DATABASE_URL;
  if (!out || !url) {
    console.error("usage: boardDump.ts <out.sql> (DATABASE_URL in the environment)");
    process.exit(1);
  }
  boardDump(url, out).then(
    () => console.log(`dump written to ${out}`),
    (err: unknown) => {
      console.error(err instanceof Error ? err.message : String(err));
      process.exit(1);
    },
  );
}
