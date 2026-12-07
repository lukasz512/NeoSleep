import { readFileSync, readdirSync, statSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";

/**
 * CORE-382: a shape the API sends is defined once, here. This guard fails when a name that
 * @neo/contracts exports is declared again in apps/pwa/src or apps/api/src.
 */
const repoRoot = join(__dirname, "../../..");
const DECLARATION = /^export\s+(?:interface|type)\s+([A-Za-z0-9_]+)/gm;

function sourceFiles(dir: string): string[] {
  return readdirSync(dir).flatMap((name) => {
    if (name === "node_modules" || name === "dist") return [];
    const full = join(dir, name);
    if (statSync(full).isDirectory()) return sourceFiles(full);
    return /\.(ts|vue)$/.test(full) && !full.endsWith(".d.ts") ? [full] : [];
  });
}

function declaredNames(file: string): string[] {
  return [...readFileSync(file, "utf8").matchAll(DECLARATION)].map((m) => m[1] as string);
}

describe("@neo/contracts is the only home of a shared shape", () => {
  const contractNames = new Set(
    sourceFiles(join(repoRoot, "packages/contracts/src"))
      .filter((f) => !f.endsWith(".spec.ts"))
      .flatMap(declaredNames),
  );

  it("@CORE-382 AC1 exports the work board vocabulary", () => {
    for (const name of ["WorkStatus", "WorkLink", "WorkAcEntry", "WorkVerifyResult", "WorkActor"]) {
      expect(contractNames.has(name), name).toBe(true);
    }
  });

  it("@CORE-382 AC2 no contract name is declared again in the PWA or the API", () => {
    const dupes: string[] = [];
    for (const dir of ["apps/pwa/src", "apps/api/src"]) {
      for (const file of sourceFiles(join(repoRoot, dir))) {
        if (file.endsWith(".spec.ts")) continue;
        for (const name of declaredNames(file)) {
          if (contractNames.has(name)) dupes.push(`${name} in ${file.replace(repoRoot, "")}`);
        }
      }
    }
    expect(dupes).toEqual([]);
  });
});
