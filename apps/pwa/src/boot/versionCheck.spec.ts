// @vitest-environment node
import { describe, it, expect } from "vitest";
import { decideVersionAction, parseDeployedNumber, fetchDeployedNumber } from "./versionCheck";

describe("@CORE-628 AC1 bundle converges to the deployed number", () => {
  it("asks for an update when version.json differs from the running number", () => {
    expect(decideVersionAction("1.2.0.544", "1.2.0.561")).toBe("update");
  });
  it("does nothing when equal or when the deployed number is unknown", () => {
    expect(decideVersionAction("1.2.0.561", "1.2.0.561")).toBe("none");
    expect(decideVersionAction("1.2.0.561", null)).toBe("none");
  });
  it("rejects malformed version.json bodies (e.g. an SPA index.html fallback)", () => {
    expect(parseDeployedNumber({ number: "1.2.0.561" })).toBe("1.2.0.561");
    expect(parseDeployedNumber({ number: "<html>" })).toBeNull();
    expect(parseDeployedNumber(null)).toBeNull();
  });
  it("returns null when the fetch fails or is not ok", async () => {
    expect(await fetchDeployedNumber((async () => { throw new Error("offline"); }) as typeof fetch)).toBeNull();
    expect(await fetchDeployedNumber((async () => new Response("", { status: 404 })) as typeof fetch)).toBeNull();
  });
});

describe("@CORE-646 AC1 one attempt per deployed number", () => {
  const mem = () => {
    const m = new Map<string, string>();
    return { getItem: (k: string) => m.get(k) ?? null, setItem: (k: string, v: string) => void m.set(k, v) };
  };
  it("acts once per number and again for a newer one", async () => {
    const { markActedOn } = await import("./versionCheck");
    const s = mem();
    expect(markActedOn("1.2.0.561", s)).toBe(true);
    expect(markActedOn("1.2.0.561", s)).toBe(false);
    expect(markActedOn("1.2.0.562", s)).toBe(true);
  });
});

describe("@CORE-646 AC2 version.json and the bundle share one resolver", () => {
  it("drops a malformed build everywhere", async () => {
    const { resolveAppVersion } = await import("./appVersion");
    expect(resolveAppVersion({ VITE_APP_VERSION: "1.2.0", VITE_APP_BUILD: " 0 " }).build).toBeNull();
  });
});
