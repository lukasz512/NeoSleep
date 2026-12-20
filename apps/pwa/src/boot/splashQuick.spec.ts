import { describe, it, expect, vi, afterEach, beforeEach } from "vitest";
import { injectBootSplash, BOOT_SPLASH_ID, SPLASH_QUICK_CLASS, SPLASH_QUICK_RELOAD_MS } from "./splash";
import { APP_STORAGE_KEYS } from "../config/storageKeys";

/** CORE-594 (P23): the entry animation stays under a second and is skipped on a quick reload. Story: docs/stories/core-594-motion.md */
const BUILT_HTML = `<!doctype html><html><head><link rel="stylesheet" crossorigin href="/assets/i.css"></head><body><div id="app"></div></body></html>`;
const COPY = { en: { slow: "s", almost: "a", retry: "r" } };
const html = injectBootSplash(BUILT_HTML, { copy: COPY });

function runInlineScript(): void {
  document.body.innerHTML = `<div id="${BOOT_SPLASH_ID}"><div class="boot-splash__status"></div></div>`;
  const script = html.match(/<script>([\s\S]*?)<\/script>/)![1]!;
  new Function(script)();
}

beforeEach(() => {
  localStorage.clear();
  document.documentElement.className = "";
  vi.stubGlobal("fetch", vi.fn(async () => new Response()));
});
afterEach(() => {
  vi.unstubAllGlobals();
  vi.resetModules();
  vi.useRealTimers();
  document.body.innerHTML = "";
});

describe("splash entry animation", () => {
  it("@CORE-584 AC4 @CORE-594 AC1 every intro animation ends under one second, fade-out included", () => {
    const css = html.match(/<style id="boot-splash-style">([\s\S]*?)<\/style>/)![1]!;
    const flying = html.match(/<style id="[^"]*flying[^"]*">([\s\S]*?)<\/style>/)?.[1] ?? html;
    const reveal = css.match(/boot-splash-reveal ([\d.]+)s [^;]*? ([\d.]+)s both/)!;
    expect(Number(reveal[1]) + Number(reveal[2])).toBeLessThan(0.7);
    expect(css).toMatch(/boot-splash-pop 610ms/);
    expect(css).toMatch(/transition: opacity 0\.3s/);
    const fl = flying.match(/animation: fl-in ([\d.]+)s ease-out ([\d.]+)s both/)!;
    expect(Number(fl[1]) + Number(fl[2])).toBeLessThan(0.7);
  });

  it("@CORE-594 AC2 the first boot plays the entry and remembers the time", () => {
    runInlineScript();
    expect(document.getElementById(BOOT_SPLASH_ID)!.classList.contains(SPLASH_QUICK_CLASS)).toBe(false);
    expect(Number(localStorage.getItem(APP_STORAGE_KEYS.lastBoot))).toBeGreaterThan(0);
  });

  it("@CORE-594 AC2 a reload within five minutes skips the entry animation, a late one plays it", () => {
    localStorage.setItem(APP_STORAGE_KEYS.lastBoot, String(Date.now() - 60_000));
    runInlineScript();
    expect(document.getElementById(BOOT_SPLASH_ID)!.classList.contains(SPLASH_QUICK_CLASS)).toBe(true);

    localStorage.setItem(APP_STORAGE_KEYS.lastBoot, String(Date.now() - SPLASH_QUICK_RELOAD_MS - 1000));
    runInlineScript();
    expect(document.getElementById(BOOT_SPLASH_ID)!.classList.contains(SPLASH_QUICK_CLASS)).toBe(false);
  });

  it("@CORE-594 AC2 a quick splash lifts without waiting for any intro animation and leaves faster", async () => {
    vi.useFakeTimers();
    document.body.innerHTML = `<div id="${BOOT_SPLASH_ID}" class="${SPLASH_QUICK_CLASS}"></div>`;
    const el = document.getElementById(BOOT_SPLASH_ID)!;
    Object.assign(el, { getAnimations: () => [{ effect: { getComputedTiming: () => ({ iterations: 1 }) }, finished: new Promise(() => {}) }] });
    const { dismissBootSplash } = await import("./bootSplash");
    dismissBootSplash();
    await vi.advanceTimersByTimeAsync(0);
    expect(el.classList.contains("boot-splash--leaving")).toBe(true);
    await vi.advanceTimersByTimeAsync(130);
    expect(document.getElementById(BOOT_SPLASH_ID)).toBeNull();
  });

  it("@CORE-594 AC3 reduced motion turns the intro animations off", () => {
    const css = html.match(/<style id="boot-splash-style">([\s\S]*?)<\/style>/)![1]!;
    expect(css).toMatch(/prefers-reduced-motion: reduce\) \{[^}]*\.boot-splash__orb \{ animation: none/);
    expect(html).toMatch(/prefers-reduced-motion: reduce\) \{ #boot-flying-logo|prefers-reduced-motion: reduce\) \{ #[^ ]+ \{ animation: none/);
  });
});
