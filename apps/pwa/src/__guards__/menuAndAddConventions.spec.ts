import { readFileSync, readdirSync, statSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";

/**
 * NEO-261: the same mistakes kept coming back because a new element was built from
 * scratch instead of copied from its siblings. These rules pin the shared look:
 *  - a context-menu item that deletes or removes is red (`base-color="error"`),
 *  - an action menu item has an icon (prepend slot or AppIcon),
 *  - a view that uses the shared add-plus classes also loads AppEntityList.css
 *    (the CSS is scoped, so the classes do nothing without the import: the plus went black).
 */
function vueFiles(dir: string): string[] {
  return readdirSync(dir).flatMap((name) => {
    const full = join(dir, name);
    if (statSync(full).isDirectory()) return vueFiles(full);
    return full.endsWith(".vue") ? [full] : [];
  });
}

const root = join(__dirname, "..");
const files = vueFiles(root).map((f) => ({
  rel: f.slice(root.length + 1),
  src: readFileSync(f, "utf-8"),
}));

/** Pickers and chip lists, not action menus: they select a value, so no icon is expected. */
const NOT_ACTION_MENUS = new Set([
  "components/ChoiceChipsField.vue",
  "components/workBoard/WorkLabelPicker.vue",
  "components/workBoard/WorkLabelsDialog.vue",
]);

const ITEM = /<VListItem\b[^>]*@click[^>]*?(?:\/>|>[\s\S]*?<\/VListItem>)/g;

describe("context menus follow the shared look", () => {
  it("delete/remove menu items are red", () => {
    const offenders: string[] = [];
    for (const f of files) {
      for (const m of f.src.matchAll(ITEM)) {
        const tag = m[0].slice(0, m[0].indexOf(">") + 1);
        if (/(delete|remove)/i.test(tag) && !/base-color="error"/.test(tag)) {
          offenders.push(`${f.rel}: ${tag.replace(/\s+/g, " ").slice(0, 100)}`);
        }
      }
    }
    expect(offenders).toEqual([]);
  });

  it("action menu items have an icon", () => {
    const offenders: string[] = [];
    for (const f of files) {
      if (NOT_ACTION_MENUS.has(f.rel)) continue;
      for (const m of f.src.matchAll(ITEM)) {
        if (!/prepend|AppIcon/.test(m[0])) {
          offenders.push(
            `${f.rel}: ${m[0].replace(/\s+/g, " ").slice(0, 100)}`,
          );
        }
      }
    }
    expect(offenders).toEqual([]);
  });
});

/**
 * CORE-380: every menu panel goes through AppMenu so it shares one look (raised surface,
 * border, shadow, icon gap). A raw <VMenu> is allowed only where the content is a
 * popover/form, not a list of actions; each exception names why.
 */
const RAW_VMENU_ALLOWED: Record<string, string> = {
  "components/AppMenu.vue": "the shared panel itself",
  "components/AppFilterBar.vue":
    "filter form popover anchored to a button, not a list of actions",
  "components/questionnaire/QrStatusButton.vue":
    "QR status popover with custom content",
  "components/workBoard/WorkItemDialog.vue":
    "work board pickers (internal staff tool)",
  "components/workBoard/WorkLabelPicker.vue":
    "work board label picker (internal staff tool)",
  "components/workBoard/WorkLabelsDialog.vue":
    "work board colour picker (internal staff tool)",
  "components/workBoard/WorkBoardToolbar.vue":
    "work board filter/view popovers (internal staff tool)",
};

describe("one context-menu component", () => {
  it("@CORE-380 AC2 no raw <VMenu> outside the allowlist", () => {
    const offenders = files
      .filter((f) => /<VMenu\b/.test(f.src) && !(f.rel in RAW_VMENU_ALLOWED))
      .map((f) => f.rel);
    expect(offenders).toEqual([]);
  });

  it("@CORE-380 AC2 the allowlist has no stale entries", () => {
    const stale = Object.keys(RAW_VMENU_ALLOWED).filter(
      (rel) => !files.some((f) => f.rel === rel && /<VMenu\b/.test(f.src)),
    );
    expect(stale).toEqual([]);
  });
});

describe("the shared add plus", () => {
  it("a file using app-entity-list__add also loads AppEntityList.css", () => {
    const offenders = files
      .filter(
        (f) =>
          f.src.includes("app-entity-list__add") &&
          !/AppEntityList\.css/.test(f.src),
      )
      .map((f) => f.rel);
    expect(offenders).toEqual([]);
  });
});
