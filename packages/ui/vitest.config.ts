import { defineConfig } from "vitest/config";
import vue from "@vitejs/plugin-vue";
import { sharedVitestResolve, sharedCoverage } from "../../vite.shared.ts";

export default defineConfig({
  plugins: [vue()],
  test: {
    coverage: sharedCoverage(import.meta.dirname),
    passWithNoTests: false,
    environment: "jsdom",
    pool: "threads",
    setupFiles: ["./vitest.setup.ts"],
    // Vuetify components import their own .css files; Vitest must run them
    // through Vite's transform (which strips/handles CSS) instead of Node's
    // native loader (which can't parse .css at all).
    server: { deps: { inline: [/vuetify/] } },
  },
  resolve: sharedVitestResolve(),
});
