import { describe, it, expect, vi } from "vitest";
import { scrollFieldIntoView } from "./useFocusIntoView";

function el(tag: string) {
  const e = document.createElement(tag);
  e.scrollIntoView = vi.fn();
  return e;
}

describe("scrollFieldIntoView", () => {
  it("@CORE-675 AC3 centers a focused input on a touch device", () => {
    const input = el("input");
    expect(scrollFieldIntoView(input, true)).toBe(true);
    expect(input.scrollIntoView).toHaveBeenCalledWith({ block: "center", behavior: "smooth" });
  });
  it("@CORE-675 AC3 leaves desktop focus alone", () => {
    const input = el("input");
    expect(scrollFieldIntoView(input, false)).toBe(false);
    expect(input.scrollIntoView).not.toHaveBeenCalled();
  });
  it("@CORE-675 AC3 ignores non-field elements", () => {
    const btn = el("button");
    expect(scrollFieldIntoView(btn, true)).toBe(false);
  });
});
