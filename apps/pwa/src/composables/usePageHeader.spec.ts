import { describe, it, expect } from "vitest";
import { isPageHeaderVisible, pageHeaderProgress } from "./usePageHeader";

describe("pageHeaderProgress (CORE-413)", () => {
  it("@CORE-413 AC3 grows from 0 at the top to 1 after the scroll range and never leaves 0..1", () => {
    expect(pageHeaderProgress(0)).toBe(0);
    expect(pageHeaderProgress(24)).toBe(0.5);
    expect(pageHeaderProgress(48)).toBe(1);
    expect(pageHeaderProgress(400)).toBe(1);
    expect(pageHeaderProgress(-30)).toBe(0);
  });

  it("@CORE-413 AC2 is back at 0 when the user returns to the top, so the subtitle shows again", () => {
    expect(pageHeaderProgress(300)).toBe(1);
    expect(pageHeaderProgress(0)).toBe(0);
  });
});

describe("isPageHeaderVisible (CORE-129)", () => {
  it("shows the row by default, on desktop and phone", () => {
    expect(isPageHeaderVisible({ recordHeaderClaimed: false, isMobile: false, routeMeta: {} })).toBe(true);
    expect(isPageHeaderVisible({ recordHeaderClaimed: false, isMobile: true, routeMeta: {} })).toBe(true);
  });

  it("hides it while a detail view shows its record header (NEO-56)", () => {
    expect(isPageHeaderVisible({ recordHeaderClaimed: true, isMobile: false, routeMeta: {} })).toBe(false);
  });

  it("hides it on phones only, for a view that draws its own header there (Calendario)", () => {
    const routeMeta = { phoneOwnHeader: true };
    expect(isPageHeaderVisible({ recordHeaderClaimed: false, isMobile: true, routeMeta })).toBe(false);
    expect(isPageHeaderVisible({ recordHeaderClaimed: false, isMobile: false, routeMeta })).toBe(true);
  });
});
