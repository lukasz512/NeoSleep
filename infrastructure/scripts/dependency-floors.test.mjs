// Security floors for dependencies patched after a critical advisory (CORE-570).
// Fails when the lockfile resolves a vulnerable version again, e.g. after a bad merge.
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";

const FLOORS = {
  vite: "8.3.7", // GHSA-p4f5-76q4-ffq7
  "shell-quote": "1.11.0", // GHSA-pqg4-j6r4-53mv
  "cross-spawn": "7.1.1", // GHSA-ghv9-86vm-4v8m, GHSA-w3gc-668g-rf8f
};

const lockfile = readFileSync(new URL("../../pnpm-lock.yaml", import.meta.url), "utf8");

const resolved = (name) =>
  [...lockfile.matchAll(new RegExp(`^  '?${name}@(\\d+\\.\\d+\\.\\d+)`, "gm"))].map((m) => m[1]);

const below = (version, floor) => version.localeCompare(floor, "en", { numeric: true }) < 0;

for (const [name, floor] of Object.entries(FLOORS)) {
  test(`${name} never resolves below ${floor}`, () => {
    const versions = resolved(name);
    assert.ok(versions.length > 0, `${name} not found in pnpm-lock.yaml`);
    assert.deepEqual(versions.filter((v) => below(v, floor)), []);
  });
}
