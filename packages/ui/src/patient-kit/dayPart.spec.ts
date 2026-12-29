import { describe, expect, it } from "vitest";
import { dayPartAt } from "./dayPart";

const at = (h: number, m = 0) => new Date(2026, 11, 29, h, m);

describe("@CORE-771 AC1 dayPartAt", () => {
  it("switches sky exactly at 05:00, 11:00 and 19:00", () => {
    expect(dayPartAt(at(4, 59))).toBe("night");
    expect(dayPartAt(at(5))).toBe("morning");
    expect(dayPartAt(at(10, 59))).toBe("morning");
    expect(dayPartAt(at(11))).toBe("day");
    expect(dayPartAt(at(18, 59))).toBe("day");
    expect(dayPartAt(at(19))).toBe("night");
    expect(dayPartAt(at(0))).toBe("night");
  });
});
