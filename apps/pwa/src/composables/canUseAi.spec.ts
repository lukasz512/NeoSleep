import { describe, it, expect } from "vitest";
import { canUseAi } from "./canUseAi";

describe("canUseAi (CORE-292)", () => {
  it("@NEO-291 AC2 is on for every signed-in role", () => {
    for (const role of ["admin", "manager", "kam", "msl", "rep", "doctor", "support"] as const) {
      expect(canUseAi(role)).toBe(true);
    }
  });
  it("is off without a role", () => {
    expect(canUseAi(undefined)).toBe(false);
    expect(canUseAi(null)).toBe(false);
  });
});
