import { describe, it, expect } from "vitest";
import { readFileSync } from "node:fs";
import path from "node:path";

const read = (rel: string) => readFileSync(path.resolve(__dirname, rel), "utf8");

describe("sticky headers on the glass sheet", () => {
  it("@CORE-444 AC1 list table header cells use the glass tokens, not the opaque sheet colour", () => {
    const css = read("../components/AppEntityList.css");
    const rule = css.match(/> thead > tr > th\) \{[^}]*\}/)?.[0] ?? "";
    expect(rule).toMatch(/background:\s*var\(--glass-surface\)/);
    expect(rule).not.toMatch(/--pwa-sheet\)/);
  });

  it("@CORE-444 AC2 the record toolbar background is clear at rest and fades in with the dock progress", () => {
    const vue = read("../components/RecordToolbar.vue");
    const rule = vue.match(/\.record-toolbar-bg \{[^}]*\}/)?.[0] ?? "";
    expect(rule).toMatch(/var\(--rh-rule, 0\)/);
    expect(rule).not.toMatch(/var\(--pwa-sheet/);
  });
});
