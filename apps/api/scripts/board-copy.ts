/**
 * CLI for the work board copy (CORE-350).
 *
 *   tsx --env-file=../../.env scripts/board-copy.ts --target-env <file> [--dry-run]
 *
 * The source (the old board) is DATABASE_URL / SUPABASE_URL / SUPABASE_SERVICE_KEY from the process
 * environment. The target (prod) comes from a dotenv-style file holding the same three names.
 * Secrets are never printed.
 */
import { readFileSync } from "node:fs";
import { boardCopy } from "./boardCopy.js";

interface Conn {
  databaseUrl: string;
  supabaseUrl: string;
  serviceKey: string;
}

function arg(name: string): string | undefined {
  const i = process.argv.indexOf(`--${name}`);
  return i >= 0 ? process.argv[i + 1] : undefined;
}

function parseEnvFile(path: string): Record<string, string> {
  const out: Record<string, string> = {};
  for (const line of readFileSync(path, "utf8").split("\n")) {
    const m = /^\s*(?:export\s+)?([A-Z0-9_]+)\s*=\s*(.*?)\s*$/.exec(line);
    if (!m) continue;
    const quoted = /^(['"])(.*?)\1(?:\s+#.*)?$/.exec(m[2]);
    out[m[1]] = quoted ? quoted[2] : m[2].replace(/\s+#.*$/, "");
  }
  return out;
}

function conn(env: Record<string, string | undefined>, label: string): Conn {
  const databaseUrl = env.DATABASE_URL;
  const supabaseUrl = env.SUPABASE_URL;
  const serviceKey = env.SUPABASE_SERVICE_KEY;
  if (!databaseUrl || !supabaseUrl || !serviceKey) throw new Error(`${label}: DATABASE_URL, SUPABASE_URL and SUPABASE_SERVICE_KEY are required`);
  return { databaseUrl, supabaseUrl: supabaseUrl.replace(/\/$/, ""), serviceKey };
}

async function main(): Promise<void> {
  const targetEnvPath = arg("target-env");
  if (!targetEnvPath) throw new Error("usage: --target-env <file> [--dry-run]");
  const dryRun = process.argv.includes("--dry-run");

  const source = conn(process.env, "source (.env)");
  const target = conn(parseEnvFile(targetEnvPath), "target (--target-env)");
  const dbId = (url: string): string => {
    const u = new URL(url);
    return `${u.hostname}${u.pathname}`;
  };
  if (source.databaseUrl === target.databaseUrl || dbId(source.databaseUrl) === dbId(target.databaseUrl) || source.supabaseUrl === target.supabaseUrl) {
    throw new Error("source and target are the same database");
  }

  const headers = (c: Conn) => ({ Authorization: `Bearer ${c.serviceKey}`, apikey: c.serviceKey });

  const report = await boardCopy({
    sourceUrl: source.databaseUrl,
    targetUrl: target.databaseUrl,
    dryRun,
    copyStorageObject: async (bucket, path) => {
      const objectPath = path.split("/").map(encodeURIComponent).join("/");
      const down = await fetch(`${source.supabaseUrl}/storage/v1/object/${bucket}/${objectPath}`, { headers: headers(source) });
      if (!down.ok) throw new Error(`download ${bucket}/${path} failed: ${down.status}`);
      const body = Buffer.from(await down.arrayBuffer());
      const contentType = down.headers.get("content-type") ?? "application/octet-stream";
      const up = await fetch(`${target.supabaseUrl}/storage/v1/object/${bucket}/${objectPath}`, {
        method: "POST",
        headers: { ...headers(target), "Content-Type": contentType, "x-upsert": "true" },
        body,
      });
      if (!up.ok) throw new Error(`upload ${bucket}/${path} failed: ${up.status}`);
    },
  });

  console.log(JSON.stringify({ dryRun, ...report }, null, 2));
}

main().catch((err: unknown) => {
  console.error(err instanceof Error ? err.message : String(err));
  process.exit(1);
});
