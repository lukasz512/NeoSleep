import { describe, it, expect } from "vitest";
import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import path from "node:path";

/**
 * Security floors for dependencies patched after a critical advisory (CORE-570).
 * Fails when the lockfile resolves a vulnerable version again, e.g. after a bad merge.
 * Pure file check, no DB.
 */
const FLOORS = [
  ["vite", "8.3.7"], // GHSA-p4f5-76q4-ffq7
  ["shell-quote", "1.11.0"], // GHSA-pqg4-j6r4-53mv
  ["cross-spawn", "7.1.1"], // GHSA-ghv9-86vm-4v8m, GHSA-w3gc-668g-rf8f
] as const;

const here = path.dirname(fileURLToPath(import.meta.url));
const lockfile = readFileSync(path.resolve(here, "../../../pnpm-lock.yaml"), "utf-8");

describe("pnpm-lock.yaml security floors", () => {
  it.each(FLOORS)("never resolves %s below %s", (name, floor) => {
    const versions = [...lockfile.matchAll(new RegExp(`^  '?${name}@(\\d+\\.\\d+\\.\\d+)`, "gm"))].map((m) => String(m[1]));

    expect(versions.length).toBeGreaterThan(0);
    expect(versions.filter((v) => v.localeCompare(floor, "en", { numeric: true }) < 0)).toEqual([]);
  });
});
