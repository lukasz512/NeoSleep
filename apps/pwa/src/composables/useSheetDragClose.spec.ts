import { describe, expect, it } from "vitest";
import { SHEET_CLOSE_PX, shouldCloseSheet } from "./useSheetDragClose";

describe("shouldCloseSheet", () => {
  it("@CORE-773 AC2 closes past the distance threshold or on a quick flick, not on a small slow drag", () => {
    expect(shouldCloseSheet(SHEET_CLOSE_PX + 1, 0)).toBe(true);
    expect(shouldCloseSheet(50, 1)).toBe(true);
    expect(shouldCloseSheet(50, 0.1)).toBe(false);
    expect(shouldCloseSheet(10, 2)).toBe(false);
  });
});
