import { describe, it, expect } from "vitest";
import { parseUserAgent } from "./parseUserAgent.js";

describe("parseUserAgent (NEO-280)", () => {
  it("@NEO-280 AC5 reads an iPhone Safari click", () => {
    const ua = "Mozilla/5.0 (iPhone; CPU iPhone OS 18_1 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.1 Mobile/15E148 Safari/604.1";
    expect(parseUserAgent(ua)).toEqual({ device_type: "mobile", browser: "Safari", browser_version: "18", os: "iOS", os_version: "18" });
  });

  it("@NEO-280 AC5 reads an Android Chrome click", () => {
    const ua = "Mozilla/5.0 (Linux; Android 14; Pixel 8) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/130.0.0.0 Mobile Safari/537.36";
    expect(parseUserAgent(ua)).toEqual({ device_type: "mobile", browser: "Chrome", browser_version: "130", os: "Android", os_version: "14" });
  });

  it("@NEO-280 AC5 reads a desktop Chrome click on Windows", () => {
    const ua = "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/130.0.0.0 Safari/537.36";
    expect(parseUserAgent(ua)).toEqual({ device_type: "desktop", browser: "Chrome", browser_version: "130", os: "Windows", os_version: "10" });
  });

  it("@NEO-280 AC5 tells Chrome on iOS and Edge apart from Safari", () => {
    const chromeIos = "Mozilla/5.0 (iPhone; CPU iPhone OS 17_5 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) CriOS/126.0.0.0 Mobile/15E148 Safari/604.1";
    expect(parseUserAgent(chromeIos).browser).toBe("Chrome");
    const edge = "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/130.0.0.0 Safari/537.36 Edg/130.0.0.0";
    expect(parseUserAgent(edge).browser).toBe("Edge");
  });

  it("@NEO-280 AC5 calls an Android without Mobile a tablet and an iPad a tablet", () => {
    expect(parseUserAgent("Mozilla/5.0 (Linux; Android 13; SM-X700) AppleWebKit/537.36 Chrome/120.0.0.0 Safari/537.36").device_type).toBe("tablet");
    expect(parseUserAgent("Mozilla/5.0 (iPad; CPU OS 17_0 like Mac OS X) AppleWebKit/605.1.15 Version/17.0 Mobile/15E148 Safari/604.1").device_type).toBe("tablet");
  });

  it("@NEO-280 AC5 returns unknown for an empty or unrecognised header", () => {
    expect(parseUserAgent(undefined)).toEqual({ device_type: "unknown", browser: null, browser_version: null, os: null, os_version: null });
    expect(parseUserAgent("curl/8.0").device_type).toBe("unknown");
  });
});
