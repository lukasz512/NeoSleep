// CORE-553: CodeQL skips test files only; app and script code stays scanned.
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

const root = join(dirname(fileURLToPath(import.meta.url)), "../..");
const config = readFileSync(join(root, ".github/codeql/codeql-config.yml"), "utf-8");
const ignored = [...config.matchAll(/^\s+-\s+"([^"]+)"/gm)].map((m) => m[1]);

test("@CORE-553 AC1 the ignore list covers every kind of test file and no app or script code", () => {
  const required = ["**/*.spec.ts", "**/*.spec.mjs", "**/*.test.ts", "**/*.test.mjs", "**/__tests__/**", "**/__guards__/**", "apps/pwa/e2e/**", "apps/api/test/**", "apps/pwa/src/test/**", "clients/**/e2e/**"];
  for (const glob of required) assert.ok(ignored.includes(glob), `${glob} is ignored`);
  assert.ok(!ignored.some((p) => /src\/\*\*|scripts|routes/.test(p)), "app and script code is not ignored");
});

test("paths-ignore is a real top-level list, not a stray quoted line", () => {
  assert.match(config, /^paths-ignore:\n(\s+- "[^"\n]+"\n?)+/m);
});

test("the security workflow hands that config to CodeQL", () => {
  const wf = readFileSync(join(root, ".github/workflows/security.yml"), "utf-8");
  assert.match(wf, /config-file: \.\/\.github\/codeql\/codeql-config\.yml/);
  assert.match(wf, /queries: security-extended/);
});
