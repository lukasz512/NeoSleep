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

  it("@CORE-572 AC1 the patient card's pinned header ends fully opaque, also where scroll animations run", () => {
    const vue = read("../components/RecordToolbar.vue");
    expect(vue).toMatch(/var\(--v-theme-surface\), var\(--rh-rule, 0\)/);
    expect(vue).toMatch(/\.record-toolbar-bg \{\s*animation: record-toolbar-surface-in/);
  });

  it("@CORE-572 AC2 the list's pinned header ends fully opaque", () => {
    const vue = read("../layouts/AppLayout.vue");
    expect(vue).toMatch(/var\(--v-theme-surface\), var\(--p, 0\)\)/);
    expect(vue).not.toMatch(/calc\(0\.9 \* var\(--p/);
  });

  it("@CORE-663 AC2 the phone header's glass is a feathered tint that closes into an inset rounded glass card as --p grows", () => {
    const vue = read("../layouts/AppLayout.vue");
    const rule = vue.match(/\.layout-page-header::before \{[^}]*\}/)?.[0] ?? "";
    expect(rule).toMatch(/opacity: calc\(1 - var\(--p, 0\)\)/);
    expect(rule).toMatch(/mask-image: linear-gradient\(to bottom, #000 65%, transparent\)/);
    const card = vue.match(/\.layout-page-header::after \{[^}]*\}/)?.[0] ?? "";
    expect(card).toMatch(/opacity: var\(--p, 0\)/);
    expect(card).toMatch(/inset: 0 6px/);
    expect(rule).not.toMatch(/backdrop-filter/);
    // Dark theme gets its own card: no white lights on a dark page.
    expect(vue).toMatch(/\.layout-root\.v-theme--dark:not\(\.layout-root--desktop\) \.layout-main__inner > \.layout-page-header::after \{[^}]*rgb\(0 0 0 \/ 0\.5\)/);
  });

  it("@CORE-718 AC1 the content sheet is not a backdrop root; its desk blur lives on ::before", () => {
    const vue = read("../layouts/AppLayout.vue");
    const sheet = vue.match(/\n\.layout-main__inner \{[^}]*\}/)?.[0] ?? "";
    expect(sheet).not.toMatch(/\n\s*(-webkit-)?backdrop-filter:/);
    const before = vue.match(/\n\.layout-main__inner::before \{[^}]*\}/)?.[0] ?? "";
    expect(before).toMatch(/backdrop-filter: var\(--glass-blur\)/);
  });

  it("@CORE-718 AC2 the scrolled header card blurs what scrolls under it", () => {
    const vue = read("../layouts/AppLayout.vue");
    const card = vue.match(/\.layout-page-header::after \{[^}]*\}/)?.[0] ?? "";
    expect(card).toMatch(/backdrop-filter: blur\(14px\) saturate\(1\.6\)/);
  });

  it("@CORE-718 AC3 without backdrop-filter support the card is a nearly solid tint", () => {
    const vue = read("../layouts/AppLayout.vue");
    expect(vue).toMatch(/@supports not \(\(backdrop-filter: blur\(1px\)\) or \(-webkit-backdrop-filter: blur\(1px\)\)\)/);
  });

  it("@CORE-718 AC4 reduced transparency removes the blur and makes the card solid", () => {
    const vue = read("../layouts/AppLayout.vue");
    const block = vue.match(/@media \(prefers-reduced-transparency: reduce\) \{[\s\S]*?\n\}\n/)?.[0] ?? "";
    expect(block).toMatch(/backdrop-filter: none/);
    expect(block).toMatch(/rgb\(var\(--v-theme-surface\)\)/);
    expect(block).toMatch(/\.layout-main__inner::before/);
  });
});
