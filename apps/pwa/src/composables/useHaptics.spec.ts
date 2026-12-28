import { afterEach, describe, expect, it, vi } from "vitest";
import { haptic } from "./useHaptics";

describe("haptics (CORE-598 P18)", () => {
  afterEach(() => {
    Reflect.deleteProperty(navigator, "vibrate");
  });

  it("@CORE-598 AC1 vibrates with the pattern of the kind", () => {
    const vibrate = vi.fn(() => true);
    Object.defineProperty(navigator, "vibrate", { value: vibrate, configurable: true });
    expect(haptic("success")).toBe(true);
    expect(vibrate).toHaveBeenCalledWith([12, 40, 12]);
  });

  it("@CORE-598 AC1 does nothing where vibration is unsupported", () => {
    expect(haptic("tap")).toBe(false);
  });
});
