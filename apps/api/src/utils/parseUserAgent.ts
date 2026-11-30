import type { EmailClickDevice } from "../db/emailSend.js";

/**
 * NEO-280: reduces a User-Agent header to the coarse device facts we keep for
 * an email link click: device type, browser + major version, OS + major
 * version. The raw string is never stored. Order matters: many browsers
 * contain "Safari" or "Chrome" in their UA, so the specific ones go first.
 */
const BROWSERS: Array<[string, RegExp]> = [
  ["Edge", /\b(?:Edg|EdgA|EdgiOS)\/(\d+)/],
  ["Opera", /\b(?:OPR|OPiOS)\/(\d+)/],
  ["Samsung Internet", /\bSamsungBrowser\/(\d+)/],
  ["Firefox", /\b(?:Firefox|FxiOS)\/(\d+)/],
  ["Chrome", /\b(?:Chrome|CriOS)\/(\d+)/],
  ["Safari", /\bVersion\/(\d+)[^]*\bSafari\//],
];

function parseOs(ua: string): { os: string | null; os_version: string | null } {
  const ios = /\b(?:iPhone|iPad|iPod)\b[^)]*?\bOS (\d+)[_.]/.exec(ua);
  if (ios) return { os: "iOS", os_version: ios[1]! };
  if (/\b(?:iPhone|iPad|iPod)\b/.test(ua)) return { os: "iOS", os_version: null };
  const android = /\bAndroid (\d+)/.exec(ua);
  if (android) return { os: "Android", os_version: android[1]! };
  const windows = /\bWindows NT (\d+)/.exec(ua);
  if (windows) return { os: "Windows", os_version: windows[1]! };
  const mac = /\bMac OS X (\d+)/.exec(ua);
  if (mac) return { os: "macOS", os_version: mac[1]! };
  if (/\bCrOS\b/.test(ua)) return { os: "ChromeOS", os_version: null };
  if (/\bLinux\b/.test(ua)) return { os: "Linux", os_version: null };
  return { os: null, os_version: null };
}

function deviceType(ua: string): EmailClickDevice["device_type"] {
  if (/\b(?:iPad|Tablet)\b/.test(ua) || (/\bAndroid\b/.test(ua) && !/\bMobile\b/.test(ua))) return "tablet";
  if (/\b(?:iPhone|iPod|Mobile)\b/.test(ua)) return "mobile";
  if (/\b(?:Windows NT|Macintosh|X11|CrOS|Linux)\b/.test(ua)) return "desktop";
  return "unknown";
}

export function parseUserAgent(header: string | undefined): EmailClickDevice {
  const ua = (header ?? "").slice(0, 512);
  if (!ua) return { device_type: "unknown", browser: null, browser_version: null, os: null, os_version: null };
  let browser: string | null = null;
  let browser_version: string | null = null;
  for (const [name, re] of BROWSERS) {
    const m = re.exec(ua);
    if (m) {
      browser = name;
      browser_version = m[1]!;
      break;
    }
  }
  return { device_type: deviceType(ua), browser, browser_version, ...parseOs(ua) };
}
