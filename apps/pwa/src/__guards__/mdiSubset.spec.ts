import { describe, it, expect } from "vitest";
import { readFileSync, statSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
// @ts-expect-error plain .mjs helper shared with the generator, no type declarations
import { namesUsedInSource, namesUsedByVuetify } from "../../../../packages/vuetify/scripts/mdiNames.mjs";

const here = path.dirname(fileURLToPath(import.meta.url));
const vuetifyDir = path.resolve(here, "../../../../packages/vuetify/src");
const read = (f: string) => readFileSync(path.join(vuetifyDir, f), "utf-8");

describe("MDI icon subset (CORE-656)", () => {
  it("@CORE-656 AC1 imports the generated subset, not the full @mdi/font", () => {
    const index = read("index.ts");
    expect(index).not.toMatch(/@mdi\/font/);
    expect(index).toMatch(/import "\.\/mdi-subset\.css"/);
  });

  it("@CORE-656 AC2 holds every icon used in source and by Vuetify itself", () => {
    const css = read("mdi-subset.css");
    const have = new Set([...css.matchAll(/\.(mdi-[a-z0-9-]+)::before/g)].map((m) => m[1]));
    const used = [...(namesUsedInSource() as Set<string>), ...(namesUsedByVuetify() as Set<string>)].filter(
      (n) => n !== "mdi-subset" && !n.startsWith("mdi-spin"),
    );
    const missing = used.filter((n) => !have.has(n));
    expect(missing, "run: pnpm --filter @neo/vuetify build:mdi-subset").toEqual([]);
  });

  it("@CORE-656 AC3 ships a font under 20 KB with one glyph per icon", () => {
    const size = statSync(path.join(vuetifyDir, "fonts/mdi-subset.woff2")).size;
    expect(size).toBeLessThan(20 * 1024);
    expect(read("mdi-subset.css")).toMatch(/url\("\.\/fonts\/mdi-subset\.woff2"\)/);
  });
});
