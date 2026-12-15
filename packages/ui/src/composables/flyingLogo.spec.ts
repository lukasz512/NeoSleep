import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import {
  FLYING_LOGO_ID,
  LOGO_FLIGHT_ATTR,
  centeredBox,
  fadeOutLogo,
  flyLogoTo,
  hasFlyingLogo,
  logoAloneDelay,
  removeLogo,
  whenLogoSettled,
  markLogoSettling,
} from "./flyingLogo";

function mountLogo(): HTMLElement {
  const el = document.createElement("div");
  el.id = FLYING_LOGO_ID;
  el.getBoundingClientRect = () => ({ left: 100, top: 200, width: 286, height: 48 }) as DOMRect;
  document.body.appendChild(el);
  return el;
}

describe("flying logo (CORE-498)", () => {
  beforeEach(() => vi.useFakeTimers());
  afterEach(() => {
    removeLogo();
    document.body.innerHTML = "";
    vi.useRealTimers();
  });

  it("@CORE-498 AC2 moves to an element's box and resolves after the duration", async () => {
    const el = mountLogo();
    const target = document.createElement("div");
    target.getBoundingClientRect = () => ({ left: 20, top: 8, width: 134 }) as DOMRect;
    const done = vi.fn();
    void flyLogoTo(target, { ms: 500 }).then(done);
    expect(el.style.transform).toBe("translate(20px, 8px) scale(0.25)");
    expect(el.style.transition).toContain("500ms");
    await vi.advanceTimersByTimeAsync(499);
    expect(done).not.toHaveBeenCalled();
    // CORE-444: resolves when the transform transition itself ends, not on a bare timer.
    const end = new Event("transitionend");
    Object.assign(end, { propertyName: "transform" });
    el.dispatchEvent(end);
    await vi.advanceTimersByTimeAsync(0);
    expect(done).toHaveBeenCalled();
  });

  it("@CORE-444 resolves by the fallback timer when no transition ever ends", async () => {
    mountLogo();
    const done = vi.fn();
    void flyLogoTo({ left: 1, top: 2, width: 134 }, { ms: 500 }).then(done);
    await vi.advanceTimersByTimeAsync(1099);
    expect(done).not.toHaveBeenCalled();
    await vi.advanceTimersByTimeAsync(1);
    expect(done).toHaveBeenCalled();
  });

  it("@CORE-528 AC1 a flight whose transition is still running at the nominal end resolves only once it has finished", async () => {
    const el = mountLogo();
    let finish: () => void = () => undefined;
    const finished = new Promise<void>((r) => (finish = r));
    el.getAnimations = (() => [{ finished }]) as unknown as HTMLElement["getAnimations"];
    const done = vi.fn();
    void flyLogoTo({ left: 0, top: 0, width: 100 }, { ms: 500 }).then(done);
    await vi.advanceTimersByTimeAsync(600);
    expect(done).not.toHaveBeenCalled();
    finish();
    await vi.advanceTimersByTimeAsync(0);
    expect(done).toHaveBeenCalled();
  });

  it("@CORE-528 AC1 a stuck transition never holds the caller past the cap", async () => {
    const el = mountLogo();
    el.getAnimations = (() => [{ finished: new Promise(() => undefined) }]) as unknown as HTMLElement["getAnimations"];
    const done = vi.fn();
    void flyLogoTo({ left: 0, top: 0, width: 100 }, { ms: 500 }).then(done);
    await vi.advanceTimersByTimeAsync(2100);
    expect(done).toHaveBeenCalled();
  });

  it("@CORE-498 AC2 a plain box works, and surface flips the wordmark colour", () => {
    const el = mountLogo();
    void flyLogoTo({ left: 0, top: 0, width: 536 }, { ms: 1, surface: true });
    expect(el.style.transform).toBe("translate(0px, 0px) scale(1)");
    expect(el.hasAttribute("data-surface")).toBe(true);
    void flyLogoTo({ left: 0, top: 0, width: 536 }, { ms: 1, surface: false });
    expect(el.hasAttribute("data-surface")).toBe(false);
  });

  it("@CORE-498 AC2 a centred box keeps the wordmark's aspect ratio", () => {
    Object.assign(window, { innerWidth: 400, innerHeight: 800 });
    const box = centeredBox(268, 0.5);
    expect(box.left).toBe(66);
    expect(box.top).toBeCloseTo(400 - (268 * 90) / 536 / 2, 5);
  });

  it("@CORE-498 AC3 removeLogo drops the element and the app bar's hold", () => {
    mountLogo();
    document.documentElement.setAttribute(LOGO_FLIGHT_ATTR, "1");
    removeLogo();
    expect(hasFlyingLogo()).toBe(false);
    expect(document.documentElement.hasAttribute(LOGO_FLIGHT_ATTR)).toBe(false);
  });

  it("@CORE-498 AC3 every call is a no-op without the element", async () => {
    expect(hasFlyingLogo()).toBe(false);
    await expect(flyLogoTo({ left: 0, top: 0, width: 10 })).resolves.toBeUndefined();
    expect(() => fadeOutLogo()).not.toThrow();
    await expect(whenLogoSettled(1000)).resolves.toBeUndefined();
  });

  it("@CORE-498 AC3 a page with no logo spot fades the logo out, then drops it", async () => {
    const el = mountLogo();
    fadeOutLogo();
    expect(el.style.opacity).toBe("0");
    await vi.advanceTimersByTimeAsync(500);
    expect(hasFlyingLogo()).toBe(false);
  });

  it("@CORE-510 AC2 the card waits until the logo has been alone long enough, and never when there is no logo", () => {
    expect(logoAloneDelay(2400)).toBe(0);
    mountLogo();
    vi.spyOn(performance, "now").mockReturnValue(1000);
    expect(logoAloneDelay(2400)).toBe(1400);
    vi.spyOn(performance, "now").mockReturnValue(5000);
    expect(logoAloneDelay(2400)).toBe(0);
    vi.restoreAllMocks();
  });

  it("@CORE-498 AC4 the bar landing waits until the logo has rested mid-screen", async () => {
    markLogoSettling();
    const done = vi.fn();
    void whenLogoSettled(1300).then(done);
    await vi.advanceTimersByTimeAsync(1299);
    expect(done).not.toHaveBeenCalled();
    await vi.advanceTimersByTimeAsync(1);
    expect(done).toHaveBeenCalled();
  });
});
