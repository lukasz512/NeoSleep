/**
 * CORE-498: one logo that never leaves the screen. The static boot splash
 * (apps/pwa/src/boot/splash.ts) paints `#neo-flying-logo`; from then on this
 * module only moves it: splash centre -> login logo spot -> step back and
 * settle while signing in -> the app bar. Every function is a no-op when the
 * element is absent (no splash, or already released), so callers never branch.
 */
import { FLYING_LOGO_ID } from "@brand/logos";
export { FLYING_LOGO_ID };
/** The element's own box; moving and resizing is a transform of it. */
const BASE_WIDTH = 536;
const BASE_HEIGHT = 90;
/** How long past its nominal duration a flight may run before callers carry on regardless (CORE-528). */
const FLIGHT_FINISH_CAP_MS = 1500;
const EASE = "cubic-bezier(0.22, 1, 0.36, 1)";
/** Set on <html> while the app bar's own logo waits for the flying one to land. */
export const LOGO_FLIGHT_ATTR = "data-logo-flight";
/** Set on <html> once the flying logo sits in the app bar's corner (CORE-510). */
export const LOGO_LANDED_ATTR = "data-logo-landed";

export interface LogoBox {
  left: number;
  top: number;
  width: number;
}

let controlled = false;
let settledAt = 0;

function node(): HTMLElement | null {
  return typeof document === "undefined" ? null : document.getElementById(FLYING_LOGO_ID);
}

export function hasFlyingLogo(): boolean {
  return node() !== null;
}

function transformFor(box: LogoBox): string {
  return `translate(${box.left}px, ${box.top}px) scale(${box.width / BASE_WIDTH})`;
}

/** Freezes the splash's CSS-placed state into an explicit transform so it can transition from there. */
function takeOver(el: HTMLElement): void {
  if (controlled) return;
  controlled = true;
  const rect = el.getBoundingClientRect();
  el.style.opacity = getComputedStyle(el).opacity;
  el.style.animation = "none";
  el.style.transition = "none";
  el.style.transform = transformFor({ left: rect.left, top: rect.top, width: rect.width });
  void el.offsetWidth;
}

export function boxOf(target: Element): LogoBox {
  const rect = target.getBoundingClientRect();
  return { left: rect.left, top: rect.top, width: rect.width };
}

/** A logo of the given width centred horizontally, its vertical centre at `yFraction` of the viewport. */
export function centeredBox(width: number, yFraction: number): LogoBox {
  const height = (width * BASE_HEIGHT) / BASE_WIDTH;
  return { left: (window.innerWidth - width) / 2, top: window.innerHeight * yFraction - height / 2, width };
}

/**
 * Moves the logo to `target` (an element's box, or a plain box). `surface`
 * crossfades the wordmark colour for a light/dark surface instead of the teal
 * auth backdrop. Resolves when the move has finished.
 */
export function flyLogoTo(target: Element | LogoBox, opts: { ms?: number; surface?: boolean; ease?: string } = {}): Promise<void> {
  const el = node();
  if (!el) return Promise.resolve();
  takeOver(el);
  const box = target instanceof Element ? boxOf(target) : target;
  const ms = opts.ms ?? 900;
  el.style.transition = `transform ${ms}ms ${opts.ease ?? EASE}`;
  el.style.transform = transformFor(box);
  if (opts.surface === true) el.setAttribute("data-surface", "1");
  if (opts.surface === false) el.removeAttribute("data-surface");
  return new Promise((resolve) => {
    window.setTimeout(() => {
      // CORE-528: the timer only says the time has passed; on a loaded machine the transition starts a
      // frame or more late. Wait for the move itself to finish (capped), so callers act on a landed logo.
      // benign: a cancelled transition rejects `finished`, and then the logo is no longer moving
      const settle = (a: Animation) => a.finished.catch(() => undefined); // benign: see above
      const running = typeof el.getAnimations === "function" ? el.getAnimations().map(settle) : [];
      if (running.length === 0) return resolve();
      void Promise.race([Promise.all(running), new Promise((r) => window.setTimeout(r, FLIGHT_FINISH_CAP_MS))]).then(() => resolve());
    }, ms);
  });
}

/** Records that the logo has just come to rest mid-screen (see whenLogoSettled). */
export function markLogoSettling(): void {
  settledAt = Date.now();
}

/** Resolves once the logo has rested mid-screen for at least `ms` (immediately if it never did). */
export function whenLogoSettled(ms: number): Promise<void> {
  const left = settledAt === 0 ? 0 : Math.max(0, settledAt + ms - Date.now());
  return left === 0 ? Promise.resolve() : new Promise((resolve) => window.setTimeout(resolve, left));
}

/** The logo has landed on a real one: drop it in the same frame the real logo shows. */
export function removeLogo(): void {
  node()?.remove();
  document.documentElement.removeAttribute(LOGO_FLIGHT_ATTR);
  document.documentElement.removeAttribute(LOGO_LANDED_ATTR);
  controlled = false;
  settledAt = 0;
}

/** Nobody claims the logo on this screen (a page without the auth or app chrome): fade it out. */
export function fadeOutLogo(): void {
  const el = node();
  if (!el) return;
  takeOver(el);
  el.style.transition = "opacity 0.4s ease";
  el.style.opacity = "0";
  window.setTimeout(removeLogo, 450);
}

/**
 * How much longer to wait so the logo has been on screen for at least `visibleMs`
 * since the page started (0 when it already has, or when there is no logo).
 * The splash logo fades in over ~1.5 s; the login card waits for this so the
 * logo is seen alone in the centre first (CORE-510).
 */
export function logoAloneDelay(visibleMs: number): number {
  if (!node()) return 0;
  return Math.max(0, Math.round(visibleMs - performance.now()));
}

/** The logo has reached its corner: the app may now appear around it (CORE-510). */
export function markLogoLanded(): void {
  document.documentElement.setAttribute(LOGO_LANDED_ATTR, "1");
}

/**
 * Resolves once the app may appear (CORE-510): at once when no logo is flying to the bar,
 * otherwise when it has landed in its corner, or after `capMs` so a stuck flight never
 * leaves the app hidden.
 */
export function whenLogoLanded(capMs: number): Promise<void> {
  const root = document.documentElement;
  const started = performance.now();
  return new Promise((resolve) => {
    const check = () => {
      const waiting = root.hasAttribute(LOGO_FLIGHT_ATTR) && !root.hasAttribute(LOGO_LANDED_ATTR);
      if (!waiting || performance.now() - started > capMs) resolve();
      else requestAnimationFrame(check);
    };
    check();
  });
}
