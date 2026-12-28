/** A short tap on phones that support it; silent elsewhere (CORE-598 P18). */
export type HapticKind = "tap" | "success" | "error";

const PATTERNS: Record<HapticKind, number | number[]> = { tap: 10, success: [12, 40, 12], error: [30, 50, 30] };

export function haptic(kind: HapticKind = "tap"): boolean {
  if (typeof navigator === "undefined" || typeof navigator.vibrate !== "function") return false;
  return navigator.vibrate(PATTERNS[kind]);
}
