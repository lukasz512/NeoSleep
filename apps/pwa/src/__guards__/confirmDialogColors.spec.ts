import { readFileSync, readdirSync, statSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";

/**
 * CORE-377: destructive (red) styling belongs on the action that destroys, never on
 * Cancel / No. AppConfirmDialog's secondary button is grey by default; this guard fails
 * when a confirm dialog paints a cancel-like secondary label red, or when the dialog's
 * default drifts back to error.
 */
const CANCEL_LIKE = /app\.common\.(cancel|no)\b|\.delete\.cancel\b|\.cancel['"]/;

function vueFiles(dir: string): string[] {
  return readdirSync(dir).flatMap((name) => {
    const full = join(dir, name);
    if (statSync(full).isDirectory()) return vueFiles(full);
    return full.endsWith(".vue") ? [full] : [];
  });
}

describe("confirm dialogs: Cancel is never red", () => {
  const root = join(__dirname, "..");

  it("@CORE-377 AC1 AppConfirmDialog defaults the secondary button to neutral", () => {
    const src = readFileSync(join(root, "components/AppConfirmDialog.vue"), "utf8");
    expect(src).toMatch(/secondaryColor:\s*null/);
  });

  it("@CORE-377 AC1 no AppConfirmDialog usage makes a Cancel/No secondary red", () => {
    const offenders: string[] = [];
    for (const file of vueFiles(root)) {
      const src = readFileSync(file, "utf8");
      for (const m of src.matchAll(/<AppConfirmDialog\b[\s\S]*?\/?>(?=\s*[<\n])/g)) {
        const tag = m[0];
        const label = /:secondary-label="([^"]*)"/.exec(tag)?.[1] ?? "";
        const red = /(?::secondary-color="'?error'?"|\ssecondary-color="error")/.test(tag);
        if (red && CANCEL_LIKE.test(label)) offenders.push(file.slice(root.length + 1));
      }
    }
    expect(offenders).toEqual([]);
  });

  it("@CORE-377 AC2 the quality gate requires a uxReview verdict for UI changes", () => {
    const gate = readFileSync(join(root, "../../../.claude/hooks/quality-gate.sh"), "utf8");
    expect(gate).toMatch(/\.uxReview[^\n]*length >= 20/);
    expect(gate).toMatch(/has no 'uxReview' but this branch changes UI files/);
  });
});
