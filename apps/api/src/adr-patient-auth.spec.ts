import { describe, it, expect } from "vitest";
import { readFileSync, existsSync } from "node:fs";
import { resolve } from "node:path";

const ADR = resolve(__dirname, "../../../docs/ADR-030-patient-auth.md");

describe("ADR-030 patient auth", () => {
  it("@CORE-372 AC1 exists and names an owner ticket for every rule", () => {
    expect(existsSync(ADR)).toBe(true);
    const text = readFileSync(ADR, "utf8");
    for (const owner of [
      "NEO-293",
      "NEO-294",
      "NEO-295",
      "NEO-296",
      "NEO-297",
      "NEO-298",
      "NEO-299",
      "NEO-300",
      "NEO-301",
      "CORE-373",
      "CORE-374",
    ]) {
      expect(text).toContain(owner);
    }
    expect(text).toContain('aud="patient"');
    expect(text).toContain("Door-preservation");
  });
});
