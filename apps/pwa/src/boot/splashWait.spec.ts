import { describe, it, expect, vi, afterEach } from "vitest";
import { injectBootSplash, BOOT_SPLASH_ID } from "./splash";

/**
 * CORE-477: a long start-up wait shows the logo, then says what is happening.
 * The splash's inline script is plain ES5 inside index.html, so these tests run
 * the built HTML's script for real, with fake timers.
 */

const COPY = {
  en: { slow: "Slow en", almost: "Almost en", retry: "Retry en" },
  pl: { slow: "Wolno pl", almost: "Prawie pl", retry: "Ponów pl" },
  mx: { slow: "Lento mx", almost: "Casi mx", retry: "Reintentar mx" },
};
const BUILT = `<!doctype html><html><head></head><body><div id="app"></div></body></html>`;

function boot(opts: { apiUrl?: string; locale?: string; lang?: string } = {}): HTMLElement {
  const html = injectBootSplash(BUILT, { copy: COPY, apiUrl: opts.apiUrl });
  const script = /<script>([\s\S]*?)<\/script>/.exec(html)![1];
  document.body.innerHTML = html
    .slice(html.indexOf("<body>") + 6, html.indexOf("</body>"))
    .replace(/<script>[\s\S]*?<\/script>/, "");
  if (opts.locale) localStorage.setItem("app-settings", JSON.stringify({ locale: opts.locale }));
  if (opts.lang) vi.spyOn(navigator, "language", "get").mockReturnValue(opts.lang);
  new Function(script)();
  return document.getElementById(BOOT_SPLASH_ID)!;
}
const status = () => document.querySelector(".boot-splash__status")!;

describe("boot splash wait feedback (CORE-477)", () => {
  afterEach(() => {
    document.body.innerHTML = "";
    localStorage.clear();
    vi.useRealTimers();
    vi.unstubAllGlobals();
    vi.restoreAllMocks();
  });

  it("@CORE-477 AC1 paints the logo in both theme variants from static HTML", () => {
    const html = injectBootSplash(BUILT, { copy: COPY });
    expect(html).toContain('src="/brand/logos/logo/logo_light.svg"');
    expect(html).toContain('src="/brand/logos/logo/logo_dark.svg"');
    expect(html.indexOf('<img class="boot-splash__logo')).toBeGreaterThan(html.indexOf(`<div id="${BOOT_SPLASH_ID}"`));
  });

  it("@CORE-477 AC2 stages the wait: quiet, slow at 4 s, almost at 12 s, retry at 20 s", async () => {
    vi.useFakeTimers();
    const reload = vi.fn();
    vi.stubGlobal("location", { ...window.location, reload });
    const el = boot({ locale: "en" });

    await vi.advanceTimersByTimeAsync(3900);
    expect(status().textContent).toBe("");
    await vi.advanceTimersByTimeAsync(200);
    expect(status().textContent).toBe("Slow en...");
    expect(status().querySelectorAll(".boot-splash__dots b")).toHaveLength(3);
    expect(el.classList.contains("boot-splash--slow")).toBe(false);
    await vi.advanceTimersByTimeAsync(1000);
    expect(el.classList.contains("boot-splash--slow")).toBe(true);
    await vi.advanceTimersByTimeAsync(7000);
    expect(status().textContent).toBe("Almost en...");
    expect(status().querySelector("button")).toBeNull();
    await vi.advanceTimersByTimeAsync(8000);
    const retry = status().querySelector("button") as HTMLButtonElement;
    expect(retry.textContent).toBe("Retry en");
    retry.click();
    expect(reload).toHaveBeenCalledOnce();
  });

  it("@CORE-477 AC3 warms the API with a no-cors GET /health at once, and pings nothing without an API URL", () => {
    const fetchMock = vi.fn().mockResolvedValue(undefined);
    vi.stubGlobal("fetch", fetchMock);
    boot({ apiUrl: "https://api.example.test/" });
    expect(fetchMock).toHaveBeenCalledWith("https://api.example.test/health", { mode: "no-cors", cache: "no-store" });

    fetchMock.mockClear();
    document.body.innerHTML = "";
    boot();
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it("@CORE-477 AC4 uses the saved locale, else the browser language, from the i18n copy", async () => {
    vi.useFakeTimers();
    boot({ locale: "pl" });
    await vi.advanceTimersByTimeAsync(4100);
    expect(status().textContent).toBe("Wolno pl...");

    document.body.innerHTML = "";
    localStorage.clear();
    boot({ lang: "es-MX" });
    await vi.advanceTimersByTimeAsync(4100);
    expect(status().textContent).toBe("Lento mx...");
  });

  it("@CORE-477 AC5 announces politely and goes silent once the splash is removed", async () => {
    vi.useFakeTimers();
    boot({ locale: "en" });
    expect(status().getAttribute("role")).toBe("status");
    expect(status().getAttribute("aria-live")).toBe("polite");
    const detached = status();
    document.getElementById(BOOT_SPLASH_ID)!.remove();
    await vi.advanceTimersByTimeAsync(25000);
    expect(detached.textContent).toBe("");
    expect(injectBootSplash(BUILT, { copy: COPY })).toMatch(/prefers-reduced-motion: reduce\) \{ \.boot-splash__brand/);
  });
});
