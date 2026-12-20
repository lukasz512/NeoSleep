// CORE-656: which Material Design Icons the app really uses.
// Shared by the generator (build-mdi-subset.mjs) and the guard spec.
import { execFileSync } from "node:child_process";
import { readFileSync } from "node:fs";
import { createRequire } from "node:module";
import { dirname, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";

const here = dirname(fileURLToPath(import.meta.url));
export const repoRoot = resolve(here, "../../..");

const SOURCE_RE = /\.(vue|ts|js|mjs|scss|css|json|html)$/;
const SKIP_RE = /(\.spec\.|\.test\.|\/e2e\/|^docs\/|^\.claude\/|pnpm-lock|^packages\/vuetify\/src\/mdi-subset|^packages\/vuetify\/scripts\/)/;

/** Every `mdi-*` class name written in tracked source files. */
export function namesUsedInSource() {
  const files = execFileSync("git", ["ls-files"], { cwd: repoRoot, encoding: "utf8", maxBuffer: 64 << 20 })
    .split("\n")
    .filter((f) => SOURCE_RE.test(f) && !SKIP_RE.test(f));
  const names = new Set();
  for (const f of files) {
    let text;
    try { text = readFileSync(join(repoRoot, f), "utf8"); } catch { continue; }
    for (const m of text.matchAll(/\bmdi-[a-z0-9]+(?:-[a-z0-9]+)*/g)) names.add(m[0]);
  }
  return names;
}

/** The icons Vuetify's own components draw (arrows, checkboxes, clear, ...). */
export function namesUsedByVuetify() {
  const require = createRequire(join(repoRoot, "packages/vuetify/package.json"));
  const file = join(dirname(require.resolve("vuetify/package.json")), "lib/iconsets/mdi.js");
  return new Set(readFileSync(file, "utf8").match(/\bmdi-[a-z0-9]+(?:-[a-z0-9]+)*/g) ?? []);
}

export function mdiCssPath() {
  const require = createRequire(join(repoRoot, "packages/vuetify/package.json"));
  return join(dirname(require.resolve("@mdi/font/package.json")), "css/materialdesignicons.css");
}
