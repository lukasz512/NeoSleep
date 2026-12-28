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
