import { describe, expect, it } from "vitest";
import { calmTrend } from "./nights";
import type { PatientNight } from "./api";

const n = (calm: number): PatientNight => ({ date: "2026-12-01", calm_pct: calm, hours_slept: 7, device_worn: true, sleepiness: 2, jaw_pain: false });

describe("calmTrend (NEO-348)", () => {
  it("has nothing without nights", () => {
    expect(calmTrend([])).toEqual({ recent: null, previous: null });
  });
  it("averages the newest 7 and the 7 before, rounded", () => {
    const rows = [...Array(7).fill(80), ...Array(7).fill(60), 10].map(n);
    expect(calmTrend(rows)).toEqual({ recent: 80, previous: 60 });
  });
  it("has no previous average until an earlier night exists", () => {
    expect(calmTrend([n(70), n(71)])).toEqual({ recent: 71, previous: null });
  });
});
