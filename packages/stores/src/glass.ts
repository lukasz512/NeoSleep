import { defineStore } from "pinia";
import { ref } from "vue";

const STORAGE_KEY = "neosleep-glass-transparency";
export const GLASS_TRANSPARENCY_DEFAULT = 60;

function clamp(v: number): number {
  return Math.min(100, Math.max(0, Math.round(v)));
}

function readStored(): number {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (raw !== null && raw.trim() !== "" && Number.isFinite(Number(raw))) return clamp(Number(raw));
  } catch {
    // benign: storage unavailable — fall through to the default.
  }
  return GLASS_TRANSPARENCY_DEFAULT;
}

function apply(value: number): void {
  if (typeof document === "undefined") return;
  document.documentElement.style.setProperty("--glass-t", String(value / 100));
}

/**
 * CORE-412: how see-through the glass surfaces are (0 = most opaque,
 * 100 = most transparent). Only a unitless --glass-t is set on <html>; the
 * theme tokens in theme.scss turn it into an alpha between the per-theme
 * floor and ceiling, so text stays AA at every position.
 */
export const useGlassStore = defineStore("glass", () => {
  const transparency = ref(readStored());
  apply(transparency.value);

  function setTransparency(value: number): void {
    transparency.value = clamp(value);
    apply(transparency.value);
    try {
      localStorage.setItem(STORAGE_KEY, String(transparency.value));
    } catch {
      // benign: storage unavailable — the choice just won't persist.
    }
  }

  return { transparency, setTransparency };
});
