// @vitest-environment node
import { describe, it, expect } from "vitest";
import { readFileSync } from "node:fs";
import { resolveAppVersion } from "./appVersion";

describe("resolveAppVersion", () => {
  it("reads version, build number and channel from a CI build", () => {
    expect(resolveAppVersion({ VITE_APP_VERSION: "1.0.0", VITE_APP_BUILD: "12", VITE_APP_CHANNEL: "prod" }))
      .toEqual({ version: "1.0.0", build: 12, channel: "prod" });
  });

  it("treats a build without CI variables as local with no build number", () => {
    expect(resolveAppVersion({ VITE_APP_VERSION: "1.0.0" }))
      .toEqual({ version: "1.0.0", build: null, channel: "local" });
  });

  it("drops a missing, zero, negative or non-numeric build number instead of showing it", () => {
    for (const bad of ["", "0", "-3", "12a", "1.5"]) {
      expect(resolveAppVersion({ VITE_APP_VERSION: "1.0.0", VITE_APP_BUILD: bad }).build).toBeNull();
    }
  });

  it("falls back to local for an unknown channel", () => {
    expect(resolveAppVersion({ VITE_APP_VERSION: "1.0.0", VITE_APP_CHANNEL: "staging" }).channel).toBe("local");
  });

  // CORE-154: package.json holds the 3-part version; CI appends the build as
  // the 4th part ("1.1.0.N"), so the version itself must stay plain X.Y.Z.
  it("keeps a plain X.Y.Z version in apps/pwa/package.json", () => {
    const pkg = JSON.parse(readFileSync(new URL("../../package.json", import.meta.url), "utf8")) as { version?: string };
    expect(pkg.version).toMatch(/^\d+\.\d+\.\d+$/);
  });
});

import { formatAppNumber } from "@stores";
import { pwaBranding } from "../config/pwaBranding";

// CORE-628 AC2: one number, however it is reached.
describe("@CORE-628 AC2 one app number", () => {
  it("formats version.build the same way the installed-app name does", () => {
    const info = resolveAppVersion({ VITE_APP_VERSION: "1.2.0", VITE_APP_BUILD: "561", VITE_APP_CHANNEL: "dev" });
    expect(formatAppNumber(info)).toBe("1.2.0.561");
    expect(pwaBranding({ channel: "dev", version: "1.2.0", build: "561" }).name).toBe(`NeoSleep DEV ${formatAppNumber(info)}`);
  });
  it("is the bare version when there is no build", () => {
    expect(formatAppNumber({ version: "1.2.0", build: null })).toBe("1.2.0");
  });
});
