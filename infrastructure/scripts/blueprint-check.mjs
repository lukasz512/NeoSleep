#!/usr/bin/env node
// CORE-771: checks an app against its prototype blueprint (docs/blueprints/<app>/manifest.json).
// Rules: every built/sample screen has a route and a view file; sample screens carry the Demo chip;
// views that animate honor prefers-reduced-motion; the layout carries the shell; no `todo` left;
// every `later` has a reason.
//   node infrastructure/scripts/blueprint-check.mjs [--root <dir>] [--app <name>] [--json]
import { readFileSync, existsSync, readdirSync } from "node:fs";
import { resolve, dirname } from "node:path";
import { fileURLToPath } from "node:url";

const here = dirname(fileURLToPath(import.meta.url));
const read = (p) => readFileSync(p, "utf8");

export function checkBlueprint(root, app) {
  const findings = [];
  const mpath = resolve(root, `docs/blueprints/${app}/manifest.json`);
  if (!existsSync(mpath)) return [`no manifest at docs/blueprints/${app}/manifest.json`];
  const m = JSON.parse(read(mpath));
  const routesFile = resolve(root, m.routesFile ?? "apps/pwa/src/router/routes.ts");
  const routes = existsSync(routesFile) ? read(routesFile) : "";
  for (const s of m.screens ?? []) {
    if (s.status === "todo") findings.push(`screen "${s.id}" is still todo: build it or park it as later with a reason`);
    if (s.status === "later" && !s.reason) findings.push(`screen "${s.id}" is later but has no reason`);
    if (s.status !== "built" && s.status !== "sample") continue;
    const line = routes.split("\n").find((l) => l.includes(`path: "${s.route}"`));
    if (!line) { findings.push(`screen "${s.id}": no route ${s.route}`); continue; }
    const view = /import\("\.\.\/views\/([A-Za-z0-9]+\.vue)"\)/.exec(line)?.[1];
    if (!view) continue;
    const vpath = resolve(root, "apps/pwa/src/views", view);
    if (!existsSync(vpath)) { findings.push(`screen "${s.id}": view ${view} is missing`); continue; }
    const src = read(vpath);
    if (s.status === "sample" && !/PatientDemoChip/.test(src)) findings.push(`screen "${s.id}" is sample data but ${view} has no PatientDemoChip`);
    if (/(animation|transition)\s*:/.test(src) && !/prefers-reduced-motion/.test(src) && !/\bpk-/.test(src)) findings.push(`${view} animates without prefers-reduced-motion`);
    const small = /font-size:\s*(\d+)px/g;
    for (let x; (x = small.exec(src)); ) if (Number(x[1]) < 12) findings.push(`${view} has font-size ${x[1]}px (minimum 12px)`);
  }
  const layout = resolve(root, m.layoutFile ?? "apps/pwa/src/layouts/PatientLayout.vue");
  if (existsSync(layout)) {
    const l = read(layout);
    for (const part of m.shellComponents ?? ["PatientAppBar", "PatientTabBar", "PatientSky"]) if (!l.includes(`<${part}`)) findings.push(`layout lacks <${part}> (shell contract)`);
  }
  return findings;
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const a = process.argv.slice(2);
  const val = (f, d) => (a.includes(f) ? a[a.indexOf(f) + 1] : d);
  const root = resolve(val("--root", resolve(here, "../..")));
  const apps = a.includes("--app") ? [val("--app")] : existsSync(resolve(root, "docs/blueprints")) ? readdirSync(resolve(root, "docs/blueprints")) : [];
  const all = apps.flatMap((app) => checkBlueprint(root, app).map((f) => `[${app}] ${f}`));
  if (a.includes("--json")) console.log(JSON.stringify(all));
  else if (all.length) console.error("blueprint-check:\n" + all.map((f) => "  - " + f).join("\n"));
  else console.log("blueprint-check: ok");
  process.exit(all.length ? 1 : 0);
}
