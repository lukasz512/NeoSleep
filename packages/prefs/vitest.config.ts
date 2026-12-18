import { defineConfig } from "vitest/config";
import { sharedCoverage } from "../../vite.shared.ts";

export default defineConfig({
  test: {
    coverage: sharedCoverage(import.meta.dirname),
    passWithNoTests: false,
    environment: "jsdom",
  },
});
