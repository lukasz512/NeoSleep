/**
 * @neo/contracts — the shapes the API sends and the apps read, defined once (CORE-382).
 * Types only: no runtime code, no dependencies. apps/pwa and apps/web import it through the
 * `@contracts` alias (vite.shared.ts), apps/api through this compiled package.
 */
export type * from "./workBoard.js";
