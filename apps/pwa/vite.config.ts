import { resolveAppVersion } from "./src/boot/appVersion";
import fs from "fs";
import { createRequire } from "module";
import path from "path";
import { fileURLToPath } from "url";
import { defineConfig, mergeConfig } from "vite";
import vue from "@vitejs/plugin-vue";
import vuetify from "vite-plugin-vuetify";
import { VitePWA } from "vite-plugin-pwa";
import type { VitePWAOptions } from "vite-plugin-pwa";
import basicSsl from "@vitejs/plugin-basic-ssl";
import type { Plugin } from "vite";
import { sharedViteConfig } from "../../vite.shared.ts";
import { injectBootSplash, type SplashCopy } from "./src/boot/splash.ts";
import { NAVIGATE_FALLBACK_DENYLIST } from "./src/config/pwaFiles.ts";
import { pwaBranding, type PwaBranding } from "./src/config/pwaBranding.ts";

/** Boot splash wait copy, straight from the i18n source of truth (en/pl/mx). */
function loadSplashCopy(): Record<string, SplashCopy> {
  const read = (locale: string): SplashCopy => {
    const json = JSON.parse(fs.readFileSync(path.resolve(__dirname, `../../packages/i18n/${locale}.json`), "utf8")) as Record<string, string>;
    return { slow: json["app.bootSplash.slow"], almost: json["app.bootSplash.almost"], retry: json["app.bootSplash.retry"] };
  };
  return { en: read("en"), pl: read("pl"), mx: read("mx") };
}

/** Paints the auth backdrop from static HTML before any JS runs — see src/boot/splash.ts. */
function bootSplashPlugin(): Plugin {
  // "post": after Vite has injected the built CSS/JS links, which the splash
  // transform rewrites to be non-render-blocking.
  return { name: "neo-boot-splash", transformIndexHtml: { order: "post", handler: (html) => injectBootSplash(html, { copy: loadSplashCopy(), apiUrl: process.env.VITE_API_URL }) } };
}

/** iOS ignores the manifest icons and takes apple-touch-icon from index.html,
 *  so the dev build swaps that link too (CORE-178). */
function appleTouchIconPlugin(href: string): Plugin {
  return {
    name: "neo-apple-touch-icon",
    transformIndexHtml: (html) => html.replace('href="/apple-touch-icon.png"', `href="${href}"`),
  };
}

/** Writes /version.json with the same number the bundle and manifest carry, so
 *  a running page can tell it is behind the deploy (CORE-628, versionCheck.ts).
 *  Not in the worker's precache (json is not globbed), so it is always live. */
function versionFilePlugin(number: string): Plugin {
  return {
    name: "neo-version-file",
    generateBundle() {
      this.emitFile({ type: "asset", fileName: "version.json", source: JSON.stringify({ number }) });
    },
  };
}

interface NeoPwaOptions {
  name: string;
  shortName: string;
  startUrl?: string;
  description?: string;
  themeColor?: string;
  backgroundColor?: string;
  icon192?: string;
  icon512?: string;
  iconMaskable512?: string;
}

/** The manifest must always come from the network. vite-plugin-pwa precaches
 *  it by default and the worker serves precache cache-first, so Chrome's
 *  app-identity check got the previous deploy's copy (NEO-327). Must sit after
 *  VitePWA in the plugin list. */
function manifestNotPrecachedPlugin(): Plugin {
  return {
    name: "neo-manifest-not-precached",
    buildStart() {
      const api = this.environment.config.plugins.find((p) => p.name === "vite-plugin-pwa")?.api as
        | { extendManifestEntries: (fn: (entries: { url: string }[]) => { url: string }[]) => void }
        | undefined; // plugin's documented API; absent only when PWA is disabled
      api?.extendManifestEntries((entries) => entries.filter((e) => e.url !== "manifest.webmanifest"));
    },
  };
}

function neoPwaPlugin(opts: NeoPwaOptions): ReturnType<typeof VitePWA> {
  const config: Partial<VitePWAOptions> = {
    registerType: "autoUpdate",
    // Registered from the app itself (src/boot/serviceWorkerUpdate.ts, NEO-125),
    // which also reloads into a new deploy; the injected registerSW.js only
    // registered and left people on the cached previous version.
    injectRegister: false,
    // Real files in public/, generated from the brand icon by
    // scripts/generate-pwa-icons.mjs (NEO-87). Before they existed every icon
    // URL fell through to the SPA's index.html, so Chrome never offered
    // "Install app" and iOS used a screenshot as the home-screen icon.
    includeAssets: ["favicon.ico", "apple-touch-icon.png", "apple-touch-icon-dev.png"],
    manifest: {
      id:               opts.startUrl ?? "/",
      name:             opts.name,
      short_name:       opts.shortName,
      description:      opts.description ?? opts.name,
      start_url:        opts.startUrl ?? "/",
      scope:            "/",
      display:          "standalone",
      theme_color:      opts.themeColor      ?? "#128F83",
      background_color: opts.backgroundColor ?? "#082A27",
      // Long-press on the home-screen icon: straight into a new board ticket (CORE-595).
      shortcuts: [{ name: "New ticket", short_name: "New ticket", url: "/platform/board?new=1", icons: [{ src: "/icon-192.png", sizes: "192x192", type: "image/png" }] }],
      icons: [
        { src: opts.icon192 ?? "/icon-192.png", sizes: "192x192", type: "image/png" },
        { src: opts.icon512 ?? "/icon-512.png", sizes: "512x512", type: "image/png" },
        { src: opts.iconMaskable512 ?? "/icon-maskable-512.png", sizes: "512x512", type: "image/png", purpose: "maskable" },
      ],
    },
    workbox: {
      // autoUpdate does not set these by itself (NEO-125): without them a new
      // deploy's worker sits in "waiting" until every tab and the installed
      // app are fully closed — on a phone, practically never.
      skipWaiting: true,
      clientsClaim: true,
      navigateFallbackDenylist: NAVIGATE_FALLBACK_DENYLIST,
      globPatterns: ["**/*.{js,css,html,ico,png,svg,woff2}"],
      runtimeCaching: [
        { urlPattern: /^https?:\/\/.*\/api\//, handler: "NetworkOnly" },
        { urlPattern: /^https?:\/\/.*\/auth\//, handler: "NetworkOnly" },
        {
          urlPattern: /^https:\/\/fonts\.googleapis\.com\//,
          handler: "StaleWhileRevalidate",
          options: { cacheName: "google-fonts-stylesheets" },
        },
        {
          urlPattern: /^https:\/\/fonts\.gstatic\.com\//,
          handler: "CacheFirst",
          options: {
            cacheName: "google-fonts-webfonts",
            expiration: { maxAgeSeconds: 60 * 60 * 24 * 365 },
          },
        },
      ],
    },
  };
  return VitePWA(config);
}

const __dirname = path.dirname(fileURLToPath(import.meta.url));

// App version (shown under the login badge, sent with diagnostics) comes from
// this app's package.json — the single place it's bumped. Set on process.env
// before Vite loads env, so it wins over any VITE_APP_VERSION in .env files.
// Build number + channel are set by CI (see deploy-pwa.yml).
const pkg = JSON.parse(fs.readFileSync(path.join(__dirname, "package.json"), "utf8")) as { version: string };
process.env.VITE_APP_VERSION = pkg.version;
// Installed-app name + icons: the dev deploy looks different from prod (CORE-178).
// One resolver for the bundle, the manifest name and version.json (CORE-646):
// a malformed VITE_APP_BUILD is dropped the same way everywhere.
const appInfo = resolveAppVersion({ ...process.env });
const appNumber = appInfo.build === null ? appInfo.version : `${appInfo.version}.${appInfo.build}`;
const branding: PwaBranding = pwaBranding({
  channel: process.env.VITE_APP_CHANNEL,
  version: pkg.version,
  build: appInfo.build ?? undefined,
});
// Every public Vuetify component entry (vuetify/components/VBtn, …), read
// from the package's own components/index.js re-export list rather than a
// glob — the lib/components folder also ships unfinished internals (e.g.
// VOverflowBtn, commented out of that index) that fail to pre-bundle.
function vuetifyComponentEntries(): string[] {
  const vuetifyRoot = path.dirname(createRequire(import.meta.url).resolve("vuetify/package.json"));
  const index = fs.readFileSync(path.join(vuetifyRoot, "lib/components/index.js"), "utf8");
  return [...index.matchAll(/^export \* from "\.\/(\w+)\/index\.js";/gm)].map((m) => `vuetify/components/${m[1]}`);
}

// Dev-server proxy target for /api, /auth, /health — never used in production
// builds (those get VITE_API_URL baked in at build time by CI, see deploy-pwa.yml).
// Defaults to the local API server; set VITE_DEV_API_TARGET to a remote HTTPS URL
// (e.g. the Render deploy) to test against a deployed API instead.
const devApiTarget = process.env.VITE_DEV_API_TARGET || "http://localhost:3000";
const devApiIsHttps = devApiTarget.startsWith("https://");

export default defineConfig(mergeConfig(sharedViteConfig(__dirname), {
  plugins: [
    // Self-signed HTTPS for the dev server, only needed when proxying to a
    // remote HTTPS target — Secure session cookies are dropped by the browser
    // if the dev server itself isn't served over HTTPS.
    ...(devApiIsHttps ? [basicSsl()] : []),
    vue(),
    bootSplashPlugin(),
    appleTouchIconPlugin(branding.appleTouchIcon),
    neoPwaPlugin({
      name:            branding.name,
      shortName:       branding.shortName,
      icon192:         branding.icon192,
      icon512:         branding.icon512,
      iconMaskable512: branding.iconMaskable512,
      description: "Sales rep CRM for NeoSleep — manage HCPs, leads, and post-call forms.",
      startUrl:    "/",
    }),
    manifestNotPrecachedPlugin(),
    versionFilePlugin(appNumber),
    vuetify({
      autoImport: true,
      styles: { configFile: "src/styles/vuetify-settings.scss" },
    }),
  ],
  // One copy of each, always (NEO-80). pnpm can resolve the same version twice
  // with different peer sets (vue-router@5 for apps/pwa vs packages/ui did),
  // and a production build then bundles both: packages/ui's useRoute() looks
  // up the other copy's injection key, gets undefined, and the login page
  // never renders. Dev mode prebundles a single copy, so only prod breaks.
  resolve: {
    dedupe: ["vue", "vue-router", "pinia", "vue-i18n"],
  },
  css: {
    preprocessorOptions: {
      sass: { api: "modern-compiler" },
      scss: { api: "modern-compiler" },
    },
  },
  build: {
    // Vite 8 bundles with Rolldown: the Rollup `manualChunks` object form is
    // gone, so the same two long-lived vendor chunks are declared as
    // codeSplitting groups. Each group also captures its matched modules'
    // dependencies (Rolldown default), mirroring what manualChunks did.
    rolldownOptions: {
      output: {
        codeSplitting: {
          groups: [
            // Higher priority first, so vue itself lands here and not in the
            // vuetify chunk (vuetify's framework entry imports vue).
            { name: "vue", priority: 2, test: /[\\/]node_modules[\\/](?:vue|vue-router|pinia|vue-i18n)[\\/]/ },
            // Only vuetify's package entry (createVuetify + its composables),
            // exactly what `manualChunks: { vuetify: ["vuetify"] }` resolved to —
            // auto-imported components (vuetify/components/*) stay with the
            // views that use them.
            { name: "vuetify", priority: 1, test: /[\\/]node_modules[\\/]vuetify[\\/]lib[\\/]framework\.js$/ },
          ],
        },
      },
    },
  },
  // vite-plugin-vuetify's autoImport injects per-component imports
  // (vuetify/components/VBtn, …) during transform, which Vite's startup
  // dependency scanner never sees. On a cold cache (every CI run) Vite then
  // discovers them on the first page load and force-reloads the page
  // ("optimized dependencies changed. reloading") — mid-test for Playwright,
  // wiping a half-filled login form or bouncing an authenticated /login to
  // /patients. Pre-bundling them up front removes that late reload.
  optimizeDeps: {
    include: vuetifyComponentEntries(),
  },
  appType: "spa",
  server: {
    host: true,
    // Pre-transform the entry's import graph as soon as the dev server starts,
    // instead of on the first page load — a cold first load was ~22s of
    // on-demand transforms (600+ module requests) otherwise.
    // CORE-763: every routed view too — the e2e specs that opened a route nobody had opened yet
    // (patient app, inbox, documents, 404) lost their 5 s expect to the compiler.
    warmup: { clientFiles: ["./src/main.ts", "./src/App.vue", "./src/layouts/*.vue", "./src/views/*.vue"] },
    proxy: {
      "/api":    { target: devApiTarget, changeOrigin: true, secure: devApiIsHttps },
      "/auth":   { target: devApiTarget, changeOrigin: true, secure: devApiIsHttps },
      "/health": { target: devApiTarget, changeOrigin: true, secure: devApiIsHttps },
    },
  },
}));
