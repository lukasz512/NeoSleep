import { describe, it, expect } from "vitest";
import { isPullToRefresh, PULL_THRESHOLD_PX } from "./usePullToRefresh";

describe("isPullToRefresh", () => {
  it("@CORE-676 AC1 a long vertical pull from the top refreshes", () => {
    expect(isPullToRefresh(0, 5, PULL_THRESHOLD_PX + 10)).toBe(true);
  });
  it("@CORE-676 AC1 a short pull does not", () => {
    expect(isPullToRefresh(0, 0, PULL_THRESHOLD_PX - 1)).toBe(false);
  });
  it("@CORE-676 AC1 a pull while the page is scrolled down does not", () => {
    expect(isPullToRefresh(200, 0, 200)).toBe(false);
  });
  it("@CORE-676 AC1 a mostly horizontal swipe does not", () => {
    expect(isPullToRefresh(0, 150, 100)).toBe(false);
  });
});

describe("@CORE-761 AC1 the ring fills while pulling", () => {
  it("progress grows with finger travel and caps at 1", async () => {
    const { pullProgress, pullTravel, PULL_MAX_TRAVEL_PX } = await import("./usePullToRefresh");
    expect(pullProgress(0)).toBe(0);
    expect(pullProgress(45)).toBeCloseTo(0.5);
    expect(pullProgress(400)).toBe(1);
    expect(pullTravel(400)).toBeCloseTo(PULL_MAX_TRAVEL_PX);
    expect(pullTravel(45)).toBeGreaterThan(pullTravel(20));
  });
});
