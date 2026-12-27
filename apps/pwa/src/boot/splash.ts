/**
 * Static boot splash, injected into index.html at build/dev time (see
 * bootSplashPlugin in vite.config.ts). It paints the auth backdrop — medical
 * photo, brand gradient and the three breathing orbs — straight from the HTML,
 * before a single byte of the JS bundle has downloaded, parsed or run. Without
 * it the page is an empty <div id="app"> until Vue mounts: on a cold dev server
 * that measured ~22s, on a slow phone network it's however long the bundle
 * takes. Vue then takes over without a visible jump (see bootSplash.ts).
 *
 * Plain CSS only — no JS, no web fonts, no theme logic duplicated from
 * @stores: it follows the OS color scheme, then main.ts stamps
 * <html data-theme> as soon as it runs and the [data-theme] rules win.
 *
 * Relative imports on purpose: vite.config.ts loads this at config time,
 * before any path alias exists.
 */
import { brandColors } from "../../../../packages/brand/colors";
import { BRAND_AUTH_BACKGROUND_URL, BRAND_LOGO_DARK_URL, BRAND_LOGO_LIGHT_URL, FLYING_LOGO_ID } from "../../../../packages/brand/logos";
import { APP_STORAGE_KEYS } from "../config/storageKeys";

export const BOOT_SPLASH_ID = "boot-splash";
/** Set on the splash when the previous boot was this recent: no entry animation, it just lifts (CORE-594). */
export const SPLASH_QUICK_CLASS = "boot-splash--quick";
export const SPLASH_QUICK_RELOAD_MS = 5 * 60 * 1000;

// Geometry mirrors AuthOrbs' default layout (packages/ui/src/components/AuthOrbs.vue)
// so the Vue orbs land exactly where these were. Keep the two in sync.
const css = `
#${BOOT_SPLASH_ID} {
  --bs-primary: ${brandColors.primary};
  --bs-primary-light: ${brandColors.primaryLight};
  --bs-primary-dark: ${brandColors.primaryDark};
  --bs-primary-on-dark: ${brandColors.primaryOnDark};
  --bs-ground: #ffffff;
  --bs-tint: #e8f5f4;
  --bs-mint: #b8edcc;
  /* Vertical center of the orb cluster — the background reveal grows out of it. */
  --bs-orbs-y: calc(max(16px, env(safe-area-inset-top)) + clamp(24px, 10vh, 96px) + 115px + 220px);
  position: fixed;
  inset: 0;
  z-index: 2147483000;
  overflow: hidden;
  /* Swallows taps while covering — the app may already be mounted but still
     unstyled underneath (see deferBundleCss), and shouldn't be clickable blind. */
  pointer-events: auto;
  background: var(--bs-ground);
  transition: opacity 0.3s ease-out;
}
#${BOOT_SPLASH_ID}.boot-splash--leaving { opacity: 0; pointer-events: none; }
/* Intro, mirroring the post-login exit: plain ground first, the orbs pop in,
   then the photo + gradient spread out from underneath them (a circle
   growing from the orb cluster's center). The splash only lifts once this has
   played out (dismissBootSplash in bootSplash.ts). */
.boot-splash__bg {
  position: absolute; inset: 0;
  animation: boot-splash-reveal 0.5s cubic-bezier(0.22, 1, 0.36, 1) 0.1s both;
}
@keyframes boot-splash-reveal {
  from { clip-path: circle(0px at 50% var(--bs-orbs-y)); opacity: 0; }
  35% { opacity: 1; }
  to { clip-path: circle(150vmax at 50% var(--bs-orbs-y)); opacity: 1; }
}
.boot-splash__image {
  position: absolute; inset: 0;
  background: url("${BRAND_AUTH_BACKGROUND_URL}") right center / cover no-repeat;
  filter: saturate(0.75) blur(1px);
  opacity: 0.75;
}
.boot-splash__gradient {
  position: absolute; inset: 0;
  background: linear-gradient(120deg, var(--bs-tint), var(--bs-mint), var(--bs-primary-light), var(--bs-primary), var(--bs-tint));
  background-size: 400% 400%;
  opacity: 0.72;
}
.boot-splash__orb {
  position: absolute;
  aspect-ratio: 1;
  border-radius: 50%;
  background: var(--bs-primary);
  opacity: 0.5;
  /* Centered on left/top by negative margins (as AuthOrbs — not \`translate\`,
     which the CSS minifier drops next to \`transform\`), lifted by the orb's
     drift amplitude: AuthOrbs' slow sway starts from exactly there, so the
     hand-over doesn't jump. */
  width: var(--bs-size);
  margin: calc(var(--bs-size) / -2 - var(--bs-drift-y)) 0 0 calc(var(--bs-size) / -2);
  /* Pop-in (transform) and breathing (the separate scale property) compose
     instead of fighting over one property. Same Fibonacci stagger as AuthOrbs. */
  transform: scale(0);
  animation: boot-splash-pop 610ms cubic-bezier(0.34, 1.56, 0.64, 1) both, boot-splash-breath 1.5s ease-in-out infinite;
}
/* Thin orbit line just outside the rim, as on AuthOrbs. */
.boot-splash__orb::after {
  content: "";
  position: absolute;
  inset: -4%;
  border: 1px solid rgb(255 255 255 / 0.7);
  border-radius: 50%;
}
/* Composition (CORE-376) — same geometry as AuthOrbs.vue, keep the two in sync.
   No small orb: AuthOrbs pops it in after the takeover. */
.boot-splash__orb--big { --bs-size: 78vmax; left: 76%; top: 96%; --bs-drift-y: 22px; }
.boot-splash__orb--medium {
  --bs-size: 34vmax; left: 46%; top: 50%; --bs-drift-y: 16px;
  background: color-mix(in srgb, var(--bs-primary) 55%, white 45%);
  animation-duration: 610ms, 1.3s; animation-delay: 89ms, -0.45s;
}
@media (orientation: portrait) {
  .boot-splash__orb--medium { --bs-size: 44vmax; left: 34%; top: 60%; }
}
@keyframes boot-splash-pop {
  from { transform: scale(0); }
  65% { transform: scale(1.05); }
  to { transform: scale(1); }
}
/* Busy pace (the page is loading by definition) — same range AuthOrbs uses
   while busy, so the hand-over to the JS-driven loop doesn't change rhythm. */
@keyframes boot-splash-breath {
  0%, 100% { scale: 1; opacity: 0.3; }
  42% { scale: 1.16; opacity: 0.8; }
}
@media (prefers-color-scheme: dark) {
  :root:not([data-theme="light"]) #${BOOT_SPLASH_ID} { --bs-ground: #111111; }
  :root:not([data-theme="light"]) .boot-splash__image { opacity: 0.55; filter: saturate(0.65) brightness(0.9) blur(1px); }
  :root:not([data-theme="light"]) .boot-splash__gradient {
    background-image: linear-gradient(120deg, #111111, var(--bs-primary-dark), var(--bs-primary-on-dark), var(--bs-primary-dark), #111111);
    opacity: 0.7;
  }
}
:root[data-theme="dark"] #${BOOT_SPLASH_ID} { --bs-ground: #111111; }
:root[data-theme="dark"] .boot-splash__image { opacity: 0.55; filter: saturate(0.65) brightness(0.9) blur(1px); }
:root[data-theme="dark"] .boot-splash__gradient {
  background-image: linear-gradient(120deg, #111111, var(--bs-primary-dark), var(--bs-primary-on-dark), var(--bs-primary-dark), #111111);
  opacity: 0.7;
}
/* A quick reload (CORE-594): the orbs are simply there, the background is already in. */
#${BOOT_SPLASH_ID}.${SPLASH_QUICK_CLASS} { transition-duration: 0.12s; }
#${BOOT_SPLASH_ID}.${SPLASH_QUICK_CLASS} .boot-splash__bg { animation: none; }
#${BOOT_SPLASH_ID}.${SPLASH_QUICK_CLASS} .boot-splash__orb { animation-name: boot-splash-breath; transform: none; }
@media (prefers-reduced-motion: reduce) {
  /* AuthOrbs doesn't sway under reduced motion, so no drift lift here either. */
  .boot-splash__orb { animation: none; transform: none; --bs-drift-y: 0px; }
  .boot-splash__bg { animation: none; }
  #${BOOT_SPLASH_ID} { transition: none; }
}

/* Logo + staged wait status (CORE-477). The logo is there from the first frame;
   the status line only speaks once the wait is no longer normal. */
.boot-splash__status {
  position: absolute; left: 16px; right: 16px;
  bottom: calc(max(24px, env(safe-area-inset-bottom)) + 48px);
  display: flex; flex-direction: column; align-items: center; gap: 12px; text-align: center;
  min-height: 24px; color: #fff; text-shadow: 0 1px 8px rgb(0 0 0 / 0.35);
  font: 500 16px/1.4 system-ui, sans-serif;
}
.boot-splash__status > span { animation: boot-splash-brand-in 0.4s ease-out both; }
.boot-splash__dots b { font-weight: inherit; animation: boot-splash-dot 1.2s ease-in-out infinite; }
.boot-splash__dots b:nth-child(2) { animation-delay: 0.2s; }
.boot-splash__dots b:nth-child(3) { animation-delay: 0.4s; }
@keyframes boot-splash-dot { 0%, 80%, 100% { opacity: 0.2; } 30% { opacity: 1; } }
.boot-splash__retry {
  min-height: 44px; padding: 0 20px; border-radius: 12px;
  border: 1px solid rgb(255 255 255 / 0.8); background: rgb(16 49 46 / 0.55);
  color: #fff; font: inherit; cursor: pointer; text-shadow: none;
}
@keyframes boot-splash-brand-in { from { opacity: 0; transform: translateY(8px); } }
/* Past ~5 s the orbs settle into a slow breath, so a long wait reads calm, not frantic. */
#${BOOT_SPLASH_ID}.boot-splash--slow .boot-splash__orb { animation-duration: 610ms, 3.2s; }
@media (prefers-reduced-motion: reduce) {
  .boot-splash__status > span, .boot-splash__dots b { animation: none; }
}
`;

/**
 * The one logo (CORE-498). Its own style tag, because the splash's is removed
 * when the splash lifts and this element lives on through login and into the
 * app bar (flyingLogo.ts moves it). Same wordmark scheme as the login: white
 * on the teal backdrop in light mode, dark ink in dark mode; \`data-surface\`
 * flips it for the app bar. Placed at the splash's logo spot (36% down, 48 px).
 */
const flyingLogoCss = `
#${FLYING_LOGO_ID} {
  position: fixed; left: 0; top: 0; width: 536px; height: 90px; z-index: 2147483001; pointer-events: none;
  transform-origin: 0 0;
  transform: translate(calc(50vw - 143px), calc(36vh - 24px)) scale(0.5336);
  --fl-white: 1; --fl-ink: 0;
  animation: fl-in 0.4s ease-out 0.2s both;
}
#${FLYING_LOGO_ID} img { position: absolute; inset: 0; width: 100%; height: 100%; transition: opacity 0.4s ease; }
#${FLYING_LOGO_ID} .fl-white { opacity: var(--fl-white); }
#${FLYING_LOGO_ID} .fl-ink { opacity: var(--fl-ink); }
#${FLYING_LOGO_ID}[data-surface] { --fl-white: 0; --fl-ink: 1; }
@keyframes fl-in { from { opacity: 0; } }
html.${SPLASH_QUICK_CLASS}-boot #${FLYING_LOGO_ID} { animation: none; }
@media (prefers-color-scheme: dark) {
  :root:not([data-theme="light"]) #${FLYING_LOGO_ID} { --fl-white: 0; --fl-ink: 1; }
  :root:not([data-theme="light"]) #${FLYING_LOGO_ID}[data-surface] { --fl-white: 1; --fl-ink: 0; }
}
:root[data-theme="dark"] #${FLYING_LOGO_ID} { --fl-white: 0; --fl-ink: 1; }
:root[data-theme="dark"] #${FLYING_LOGO_ID}[data-surface] { --fl-white: 1; --fl-ink: 0; }
@media (prefers-reduced-motion: reduce) { #${FLYING_LOGO_ID} { animation: none; } #${FLYING_LOGO_ID} img { transition: none; } }
`;

/** Splash copy per locale, read from the i18n JSON at build time (see vite.config.ts). */
export interface SplashCopy {
  slow: string;
  almost: string;
  retry: string;
}

/** Wait stages, in ms since the splash first painted (CORE-477). */
export const SPLASH_STAGES_MS = { slow: 4000, calm: 5000, almost: 12000, retry: 20000 } as const;

function markup(): string {
  return `
<div id="${BOOT_SPLASH_ID}">
  <div class="boot-splash__bg" aria-hidden="true">
    <div class="boot-splash__image"></div>
    <div class="boot-splash__gradient"></div>
  </div>
  <span class="boot-splash__orb boot-splash__orb--big" aria-hidden="true"></span>
  <span class="boot-splash__orb boot-splash__orb--medium" aria-hidden="true"></span>
    <div class="boot-splash__status" role="status" aria-live="polite"></div>
</div>
<div id="${FLYING_LOGO_ID}" aria-hidden="true">
  <img class="fl-white" src="${BRAND_LOGO_DARK_URL}" alt="" />
  <img class="fl-ink" src="${BRAND_LOGO_LIGHT_URL}" alt="" />
</div>`;
}

/**
 * JSON for the inline boot script: <, >, & and the two line separators become \uXXXX escapes, so no value
 * (copy, URL, storage key) can close the script tag or break a string literal (CodeQL js/bad-code-sanitization).
 */
export function safeJson(value: unknown): string {
  return JSON.stringify(value).replace(/[<>&\u2028\u2029]/g, (c) => `\\u${c.charCodeAt(0).toString(16).padStart(4, "0")}`);
}

/**
 * Staged wait feedback, plain ES5 so it runs before any bundle: the status line
 * says "taking longer than usual" at 4 s, "almost there" at 12 s and offers a retry
 * at 20 s; the orbs calm down at 5 s. It also fires a no-cors ping at the API's
 * unauthenticated /health right away, so a cold Cloud Run instance starts waking
 * while the bundle is still downloading. Stops by itself once the splash is gone.
 */
function script(copy: Record<string, SplashCopy>, apiUrl: string): string {
  const t = SPLASH_STAGES_MS;
  const id = safeJson(BOOT_SPLASH_ID);
  const ping = apiUrl
    ? `try{fetch(${safeJson(apiUrl.replace(/\/+$/, "") + "/health")},{mode:"no-cors",cache:"no-store"}).catch(function(){})}catch(e){}`
    : "";
  const body = `(function(){var el=document.getElementById(${id});if(!el)return;
try{var k=${safeJson(APP_STORAGE_KEYS.lastBoot)},p=+localStorage.getItem(k)||0,n=Date.now();localStorage.setItem(k,String(n));if(p&&n-p>=0&&n-p<${SPLASH_QUICK_RELOAD_MS}){el.className+=" ${SPLASH_QUICK_CLASS}";document.documentElement.className+=" ${SPLASH_QUICK_CLASS}-boot"}}catch(e){}
var C=${safeJson(copy)};var loc="";
try{loc=(JSON.parse(localStorage.getItem(${safeJson(APP_STORAGE_KEYS.settings)})||"{}")||{}).locale||""}catch(e){}
if(!C[loc]){var l=navigator.language||"";loc=l.indexOf("pl")===0?"pl":l.indexOf("es")===0?"mx":"en"}
var c=C[loc]||C.en,st=el.querySelector(".boot-splash__status");if(!c||!st)return;
function live(){return document.getElementById(${id})===el}
function say(text,retry){if(!live())return;st.textContent="";var s=document.createElement("span");s.appendChild(document.createTextNode(text));if(!retry){var d=document.createElement("i");d.className="boot-splash__dots";d.style.fontStyle="normal";d.innerHTML="<b>.</b><b>.</b><b>.</b>";s.appendChild(d)}st.appendChild(s);
if(retry){var b=document.createElement("button");b.type="button";b.className="boot-splash__retry";b.textContent=c.retry;b.onclick=function(){location.reload()};st.appendChild(b)}}
setTimeout(function(){say(c.slow)},${t.slow});
setTimeout(function(){if(live())el.className+=" boot-splash--slow"},${t.calm});
setTimeout(function(){say(c.almost)},${t.almost});
setTimeout(function(){say(c.almost,true)},${t.retry});
${ping}
})();`;
  return `<script>${body}</script>`;
}

/** Marks bundle stylesheets that were turned into non-blocking preloads (see deferBundleCss). */
export const DEFERRED_CSS_ATTR = "data-boot-deferred-css";

/**
 * The built bundle's CSS (~650 KB, mostly Vuetify) is linked in <head> as a
 * render-blocking stylesheet — the browser paints *nothing*, not even the
 * splash above, until it has downloaded. On a slow phone network that alone is
 * seconds of blank white. Turned into a high-priority preload instead, so the
 * splash paints straight away; main.ts switches it back to a stylesheet
 * (activateDeferredStyles in bootSplash.ts) and the splash only fades once it
 * has applied, so the app never shows unstyled.
 */
function deferBundleCss(html: string): string {
  return html.replace(
    /<link rel="stylesheet"([^>]*?)href="([^"]+\.css)"([^>]*)>/g,
    `<link rel="preload" as="style"$1href="$2"$3 ${DEFERRED_CSS_ATTR}>`,
  );
}

/**
 * Inlines the splash into index.html (style + background preload in <head>,
 * markup first thing in <body>) and makes the bundle CSS non-blocking. Runs
 * as a post transform, after Vite has injected the built asset links.
 */
export function injectBootSplash(
  html: string,
  opts: { copy?: Record<string, SplashCopy>; apiUrl?: string } = {},
): string {
  const head = `<link rel="preload" as="image" href="${BRAND_AUTH_BACKGROUND_URL}" fetchpriority="high">\n<style id="${BOOT_SPLASH_ID}-style">${css.replace(/\s*\n\s*/g, " ").trim()}</style>\n<style id="${FLYING_LOGO_ID}-style">${flyingLogoCss.replace(/\s*\n\s*/g, " ").trim()}</style>`;
  const withSplash = html.replace("</head>", `${head}\n</head>`).replace("<body>", `<body>${markup()}${opts.copy ? script(opts.copy, opts.apiUrl ?? "") : ""}`);
  return deferBundleCss(withSplash);
}
