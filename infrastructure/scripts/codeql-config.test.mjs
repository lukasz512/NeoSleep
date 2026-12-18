// CORE-553: CodeQL skips test files only; app and script code stays scanned.
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

const root = join(dirname(fileURLToPath(import.meta.url)), "../..");
const config = readFileSync(join(root, ".github/codeql/codeql-config.yml"), "utf-8");
const ignored = [...config.matchAll(/^\s+-\s+"([^"]+)"/gm)].map((m) => m[1]);

test("the ignore list covers spec, test and e2e files and nothing else", () => {
  assert.deepEqual(ignored, [
    "**/*.spec.ts", "**/*.spec.mjs", "**/*.test.ts", "**/*.test.mjs", "**/__tests__/**", "**/__guards__/**", "apps/pwa/e2e/**",
  ]);
  assert.ok(!ignored.some((p) => /src\/\*\*|scripts|routes/.test(p)), "app and script code is not ignored");
});

test("the security workflow hands that config to CodeQL", () => {
  const wf = readFileSync(join(root, ".github/workflows/security.yml"), "utf-8");
  assert.match(wf, /config-file: \.\/\.github\/codeql\/codeql-config\.yml/);
});
