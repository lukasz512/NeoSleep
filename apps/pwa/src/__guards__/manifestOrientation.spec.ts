import { readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";

describe("PWA manifest", () => {
  it("@CORE-562 AC3 does not lock the screen orientation (WCAG 1.3.4)", () => {
    const config = readFileSync(join(__dirname, "../../vite.config.ts"), "utf8");
    expect(config).not.toMatch(/\borientation\s*:/);
  });
});
