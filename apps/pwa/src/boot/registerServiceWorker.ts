import type { Router } from "vue-router";
import { registerSW } from "virtual:pwa-register";
import { browserDeps, createNeedReloadHandler } from "./serviceWorkerUpdate";
import { decideVersionAction, fetchDeployedNumber } from "./versionCheck";

/**
 * Registers the service worker (replaces vite-plugin-pwa's injected
 * registerSW.js, which only registered and never reloaded) and checks for a
 * new version whenever the tab comes back to the foreground (NEO-125). The
 * reload decision lives in serviceWorkerUpdate.ts, which tests can import
 * without this virtual module.
 */
export function installServiceWorkerUpdates(router: Pick<Router, "afterEach" | "resolve">, runningNumber: string): void {
  if (!("serviceWorker" in navigator)) return;
  const onNeedReload = createNeedReloadHandler(router, browserDeps());
  registerSW({
    immediate: true,
    onNeedReload,
    onRegisteredSW: (_url, registration) => {
      if (!registration) return;
      const check = async () => {
        // version.json is the deployed number (CORE-628): a bundle that lags it
        // updates the worker; a worker already updated but a page still on old
        // JS goes through the same reload policy.
        const deployed = await fetchDeployedNumber();
        if (decideVersionAction(runningNumber, deployed) === "update") onNeedReload();
        registration.update().catch(() => {
          // benign: offline or server hiccup — the next visibility change or page load checks again
        });
      };
      void check();
      document.addEventListener("visibilitychange", () => {
        if (document.visibilityState === "visible") void check();
      });
    },
  });
}
