import { defineConfig } from "vitest/config";
import vue from "@vitejs/plugin-vue";
import { sharedVitestResolve, sharedCoverage } from "../../vite.shared.ts";

export default defineConfig({
  plugins: [vue()],
  test: {
    coverage: sharedCoverage(import.meta.dirname),
    passWithNoTests: false,
    environment: "jsdom",
  },
  resolve: sharedVitestResolve(),
});
