import { test } from "node:test";
import assert from "node:assert/strict";
import { mkdtempSync, readFileSync, statSync, writeFileSync, existsSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { SECRET_FILES, setupSecrets } from "./codespaces-setup.mjs";

const tmp = () => mkdtempSync(join(tmpdir(), "cs-setup-"));
const quiet = () => {
  const lines = [];
  return { lines, log: (l) => lines.push(l) };
};

test("@CORE-533 AC1 a set secret is written 0600, never overwritten, and its value is never printed", () => {
  const root = tmp();
  const out = quiet();
  writeFileSync(join(root, ".env"), "KEEP=1\n");
  const r = setupSecrets(root, { SUPABASE_DEV_ENV: "TOP-SECRET-A", QA_DEV_JSON: '{"k":"TOP-SECRET-B"}' }, out.log);
  assert.deepEqual(r.skipped, ["SUPABASE_DEV_ENV"]);
  assert.equal(readFileSync(join(root, ".env"), "utf8"), "KEEP=1\n");
  const qa = join(root, SECRET_FILES.QA_DEV_JSON);
  assert.equal(readFileSync(qa, "utf8"), '{"k":"TOP-SECRET-B"}\n');
  assert.equal(statSync(qa).mode & 0o777, 0o600);
  assert.ok(!out.lines.join("\n").includes("TOP-SECRET"));
});

test("@CORE-533 AC2 an unset secret is named and does not fail the setup", () => {
  const root = tmp();
  const out = quiet();
  const r = setupSecrets(root, {}, out.log);
  assert.deepEqual(r.missing, Object.keys(SECRET_FILES));
  assert.ok(out.lines.join("\n").includes("SUPABASE_DEV_ENV"));
  assert.equal(existsSync(join(root, ".env")), false);
});

test("@CORE-533 AC3 devcontainer uses Node 22, forwards the ports, lists every secret and runs the setup", () => {
  const cfg = JSON.parse(readFileSync(new URL("../../.devcontainer/devcontainer.json", import.meta.url), "utf8"));
  assert.match(cfg.image, /-22-/);
  assert.deepEqual(cfg.forwardPorts, [3000, 5173, 5174]);
  assert.deepEqual(Object.keys(cfg.secrets).sort(), Object.keys(SECRET_FILES).sort());
  assert.match(cfg.postCreateCommand, /codespaces-setup\.mjs/);
});
