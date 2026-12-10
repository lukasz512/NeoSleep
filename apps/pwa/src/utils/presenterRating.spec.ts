import { describe, it, expect } from "vitest";
import { createSlideTracker, isPageSwipe, isRatingDrag, ratingFromPosition } from "./presenterRating";

describe("presenter rating (CORE-440)", () => {
  it("@CORE-440 AC2 maps the release height to 0-10: top = 10, bottom = 0", () => {
    expect(ratingFromPosition(100, 100, 800)).toBe(10);
    expect(ratingFromPosition(900, 100, 800)).toBe(0);
    expect(ratingFromPosition(500, 100, 800)).toBe(5);
    expect(ratingFromPosition(20, 100, 800)).toBe(10);
    expect(ratingFromPosition(5000, 100, 800)).toBe(0);
  });

  it("@CORE-440 AC2 only a clearly vertical drag rates; a horizontal swipe or a tap does not", () => {
    expect(isRatingDrag(5, 300)).toBe(true);
    expect(isRatingDrag(300, 20)).toBe(false);
    expect(isRatingDrag(2, 2)).toBe(false);
    expect(isPageSwipe(300, 20)).toBe(true);
    expect(isPageSwipe(5, 300)).toBe(false);
  });

  it("@CORE-440 AC1 counts the time on each slide, summed over revisits", () => {
    const t = createSlideTracker();
    t.show(1, 0);
    t.show(2, 20_000);
    t.show(1, 30_000);
    t.show(2, 35_000);
    const views = t.finish(45_000);
    expect(views).toEqual([
      { slide: 1, duration_sec: 25, rating: null },
      { slide: 2, duration_sec: 20, rating: null },
    ]);
  });

  it("@CORE-440 AC2 keeps the last rating per slide and null for a slide never rated", () => {
    const t = createSlideTracker();
    t.show(1, 0);
    t.rate(1, 4);
    t.rate(1, 9);
    t.show(2, 10_000);
    const views = t.finish(12_000);
    expect(views[0]).toMatchObject({ slide: 1, rating: 9 });
    expect(views[1]).toMatchObject({ slide: 2, rating: null });
  });
});
