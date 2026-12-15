#!/usr/bin/env node
// CORE-533: run once when a GitHub Codespace is created. Codespaces secrets arrive as
// environment variables; this writes each one to the local file the repo tooling reads.
// Never prints a value, never overwrites an existing file.
import { mkdirSync, writeFileSync } from "node:fs";
import { dirname, join } from "node:path";

/** Codespaces secret name -> file it feeds, relative to the repo root. */
export const SECRET_FILES = {
  SUPABASE_DEV_ENV: ".env",
  QA_DEV_JSON: ".claude/local/qa-dev.json",
  QA_ACCOUNTS_JSON: ".claude/local/qa-accounts.json",
  LINEAR_API_KEY: ".claude/local/linear-api-key.txt",
  LINEAR_API_KEY_WRITE: ".claude/local/linear-api-key-write.txt",
  BOARD_AGENT_TOKEN: ".claude/local/board-remote-agent-token.txt",
};

export function setupSecrets(root, env, log = console.log) {
  const result = { written: [], skipped: [], missing: [] };
  for (const [name, rel] of Object.entries(SECRET_FILES)) {
    const value = env[name];
    if (!value) {
      result.missing.push(name);
      continue;
    }
    const target = join(root, rel);
    mkdirSync(dirname(target), { recursive: true });
    try {
      // flag "wx" fails if the file exists, so there is no check-then-write gap (CodeQL js/file-system-race)
      writeFileSync(target, value.endsWith("\n") ? value : `${value}\n`, { mode: 0o600, flag: "wx" });
      result.written.push(name);
    } catch (err) {
      if (err.code !== "EEXIST") throw err;
      result.skipped.push(name);
    }
  }
  if (result.written.length) log(`codespaces-setup: wrote ${result.written.join(", ")}`);
  if (result.skipped.length) log(`codespaces-setup: kept existing files for ${result.skipped.join(", ")}`);
  if (result.missing.length) {
    log(`codespaces-setup: not set (add as Codespaces secrets): ${result.missing.join(", ")}`);
  }
  return result;
}

if (import.meta.url === `file://${process.argv[1]}`) {
  setupSecrets(process.cwd(), process.env);
}
