import { readFileSync, readdirSync, statSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";

/**
 * CORE-389: one focus ring. The global rule in theme.scss is built from --focus-ring-* tokens
 * (2px, 3.98:1 on white), and no component may paint a thicker ring.
 */
const root = join(__dirname, "..");

function files(dir: string): string[] {
  return readdirSync(dir).flatMap((name) => {
    const full = join(dir, name);
    if (statSync(full).isDirectory()) return files(full);
    return /\.(vue|css|scss)$/.test(full) ? [full] : [];
  });
}

describe("focus ring", () => {
  it("@CORE-389 AC2 the global ring uses the tokens and keeps a transparent :focus outline for forced colors", () => {
    const theme = readFileSync(join(root, "styles/theme.scss"), "utf8");
    expect(theme).toContain("--focus-ring-width: 2px");
    expect(theme).toMatch(
      /:focus-visible\s*{\s*outline: var\(--focus-ring-width\) solid var\(--focus-ring-color\)/,
    );
    expect(theme).toMatch(
      /:focus\s*{\s*outline: var\(--focus-ring-width\) solid transparent/,
    );
  });

  it("@CORE-389 AC2 no component focus rule paints a ring wider than 2px", () => {
    const offenders: string[] = [];
    for (const file of files(root)) {
      const text = readFileSync(file, "utf8");
      for (const m of text.matchAll(/:focus-visible[^{]*{[^}]*}/g)) {
        const w = /outline:\s*(\d+)px/.exec(m[0]);
        if (w && Number(w[1]) > 2)
          offenders.push(`${file.slice(root.length + 1)}: ${w[0]}`);
      }
    }
    expect(offenders).toEqual([]);
  });

  it("@CORE-389 AC3 Vuetify's grey list-item ::after border is hidden on focus", () => {
    const theme = readFileSync(join(root, "styles/theme.scss"), "utf8");
    expect(theme).toMatch(
      /\.v-list-item:focus-visible::after,\s*\.v-list-item--focus-visible::after\s*{\s*opacity: 0;/,
    );
  });

  it("@CORE-389 AC3 the search trigger is round and uses the global ring, like the bell", () => {
    const search = readFileSync(join(root, "components/GlobalSearch.vue"), "utf8");
    const trigger = /\.gs-trigger\s*{[^}]*}/.exec(search)?.[0] ?? "";
    expect(trigger).toContain("border-radius: 50%");
    expect(search).not.toMatch(/\.gs-trigger:focus-visible/);
  });
});
