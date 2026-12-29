import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { describe, expect, it } from "vitest";

/**
 * @CORE-763 AC4: the e2e dev server compiles a route on its first visit. Specs that open a route nobody opened
 * before (patient app, inbox, documents, 404) spent their 5 s expect waiting for the compiler and failed at
 * random. Vite pre-transforms the warmed files at server start, so every routed view has to be listed.
 */
describe("dev server warm-up", () => {
  const config = readFileSync(resolve(__dirname, "../../vite.config.ts"), "utf-8");

  it("@CORE-763 AC4 pre-transforms every routed view at server start, not only the shell", () => {
    const warmup = /warmup:\s*\{\s*clientFiles:\s*\[([^\]]*)\]/.exec(config)?.[1] ?? "";
    expect(warmup).toContain("./src/views/*.vue");
    expect(warmup).toContain("./src/layouts/*.vue");
  });
});
