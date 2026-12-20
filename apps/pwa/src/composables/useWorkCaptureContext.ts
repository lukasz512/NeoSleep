/**
 * What a ticket filed from the phone needs to be reproduced (CORE-595, P7): the app version, the
 * screen the admin came from and the device. Added to the Problem as a quoted line on Create.
 */
import type { Router } from "vue-router";

let lastScreen = "";

/** Remembers the last screen that is not the board, so the ticket says where the problem was seen. */
export function installScreenTracker(router: Router): void {
  router.afterEach((to, from) => {
    if (from.fullPath && from.name !== undefined && !from.path.startsWith("/platform/board")) lastScreen = from.fullPath;
    else if (!to.path.startsWith("/platform/board")) lastScreen = to.fullPath;
  });
}

export function previousScreen(): string {
  return lastScreen;
}

/** "iPhone, iOS 17.4" or "Chrome on Mac" from a user agent; short on purpose. */
export function deviceLabel(userAgent: string): string {
  const ios = /(iPhone|iPad).*OS (\d+)[_.](\d+)/.exec(userAgent);
  if (ios) return `${ios[1]}, iOS ${ios[2]}.${ios[3]}`;
  const android = /Android (\d+)/.exec(userAgent);
  if (android) return `Android ${android[1]}`;
  const browser = /(Edg|Chrome|Firefox|Version)\/(\d+)/.exec(userAgent);
  const name = browser ? (browser[1] === "Version" ? "Safari" : browser[1] === "Edg" ? "Edge" : browser[1]) : "Browser";
  const os = /Mac OS X/.test(userAgent) ? "Mac" : /Windows/.test(userAgent) ? "Windows" : /Linux/.test(userAgent) ? "Linux" : "";
  return `${name}${browser ? ` ${browser[2]}` : ""}${os ? ` on ${os}` : ""}`;
}

export interface CaptureContextInput {
  version: string;
  screen: string;
  userAgent: string;
  width: number;
  height: number;
}

export function formatCaptureContext(input: CaptureContextInput): string {
  const parts = [
    `app ${input.version}`,
    input.screen ? `came from ${input.screen}` : "",
    deviceLabel(input.userAgent),
    `${input.width}x${input.height}`,
  ].filter(Boolean);
  return `> Context: ${parts.join(" · ")}`;
}

/** The context line for this device right now. */
export function currentCaptureContext(version: string): string {
  return formatCaptureContext({
    version,
    screen: lastScreen,
    userAgent: navigator.userAgent,
    width: window.innerWidth,
    height: window.innerHeight,
  });
}

/** The Problem with the context line under it, once; text that already carries one is left alone. */
export function withCaptureContext(problem: string, context: string): string {
  if (/^> Context: /m.test(problem)) return problem;
  return problem.trim() ? `${problem.trim()}\n\n${context}` : context;
}
