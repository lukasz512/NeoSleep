import { readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";

/** CORE-592: panels that are not a v-card wear the one shared glass class, never their own opaque surface. */
const repo = join(__dirname, "../../../..");
const read = (path: string) => readFileSync(join(repo, path), "utf-8");

const PANELS: Array<{ file: string; cls: string }> = [
  { file: "apps/pwa/src/components/DeviceOrderReconciliationCard.vue", cls: "dor-card" },
  { file: "apps/pwa/src/components/dashboard/LabOrdersSwitchCard.vue", cls: "lab-switch" },
  { file: "apps/pwa/src/components/dashboard/LabOrderSyncCard.vue", cls: "sync-card" },
  { file: "apps/pwa/src/components/workBoard/WorkItemCard.vue", cls: "work-card" },
];

describe("glass panels", () => {
  it("@CORE-592 AC3 the shared class is built from the glass tokens", () => {
    const theme = read("apps/pwa/src/styles/theme.scss");
    const rule = theme.slice(theme.indexOf(".pwa-glass-panel {"));
    expect(rule).toContain("var(--glass-surface)");
    expect(rule).toContain("backdrop-filter: var(--glass-blur)");
  });

  for (const { file, cls } of PANELS) {
    it(`@CORE-592 AC3 ${cls} uses pwa-glass-panel and keeps no opaque surface of its own`, () => {
      const source = read(file);
      expect(source).toContain("pwa-glass-panel");
      const start = source.indexOf(`\n.${cls} {`);
      expect(start).toBeGreaterThan(-1);
      const block = source.slice(start, source.indexOf("}", start));
      expect(block).not.toMatch(/background:\s*rgb\(var\(--v-theme-surface\)\)/);
    });
  }
});
