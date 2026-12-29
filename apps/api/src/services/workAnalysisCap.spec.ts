import { describe, expect, it } from "vitest";
import { analysisAllowed, DEFAULT_WORK_ANALYSIS_DAILY_CAP, workAnalysisDailyCap } from "./workAnalysisCap.js";

describe("analysis daily cap (CORE-591)", () => {
  it("@CORE-591 AC1 defaults to a conservative cap and reads the override", () => {
    expect(workAnalysisDailyCap({})).toBe(DEFAULT_WORK_ANALYSIS_DAILY_CAP);
    expect(DEFAULT_WORK_ANALYSIS_DAILY_CAP).toBeLessThanOrEqual(5);
    expect(workAnalysisDailyCap({ WORK_ANALYSIS_DAILY_CAP: "12" })).toBe(12);
    expect(workAnalysisDailyCap({ WORK_ANALYSIS_DAILY_CAP: "0" })).toBe(0);
  });

  it("@CORE-591 AC1 ignores a bad value", () => {
    expect(workAnalysisDailyCap({ WORK_ANALYSIS_DAILY_CAP: "many" })).toBe(DEFAULT_WORK_ANALYSIS_DAILY_CAP);
    expect(workAnalysisDailyCap({ WORK_ANALYSIS_DAILY_CAP: "-3" })).toBe(DEFAULT_WORK_ANALYSIS_DAILY_CAP);
  });

  it("@CORE-591 AC1 stops at the cap", () => {
    expect(analysisAllowed(4, 5)).toBe(true);
    expect(analysisAllowed(5, 5)).toBe(false);
    expect(analysisAllowed(0, 0)).toBe(false);
  });
});
