#!/usr/bin/env node
// flake-hunt-plan — what one flake hunt run tests (CORE-58, reshaped by CORE-450).
//
//   node infrastructure/scripts/flake-hunt-plan.mjs   → plan in $GITHUB_OUTPUT
//
// Used by .github/workflows/e2e-flake-hunt.yml. env: EVENT (github.event_name) and, for a
// manual or ready run, INPUT_SPECS / INPUT_REPEAT / INPUT_BROWSERS / INPUT_READY. A ready run
// diffs against origin/dev. A plan has up to two legs (WebKit gets the most repeats because it
// is the engine that differs between runner images); `skip` is true when nothing should run.
// English only (CLAUDE.md). No dependencies beyond Node.

import { execFileSync } from "node:child_process";
import { appendFileSync } from "node:fs";
import { fileURLToPath } from "node:url";

const ENGINES = ["chromium", "firefox", "webkit"];
const MAX_REPEAT = 50;
const SPEC_RE = /^apps\/pwa\/e2e\/[^/]+\.spec\.ts$/;

const PINNED = ["ubuntu-24.04"];
const BOTH = ["ubuntu-24.04", "ubuntu-latest"];
const none = { skip: true, specs: "", repeat: 0, browsers: "", repeat2: 0, browsers2: "", images: PINNED };

/**
 * @returns {{skip: boolean, specs: string, repeat: number, browsers: string, repeat2: number, browsers2: string}}
 * specs "" = the whole suite; repeat2/browsers2 are the optional second leg.
 */
export function huntPlan({ event, changed = [], inputs = {}, ready = false, label = "", dayOfWeek = -1, devChanged = true }) {
  // A plain push never hunts: a work-in-progress red test is a test bug, plain CI catches it (CORE-450 D1).
  if (event === "push") return none;
  if (event === "pull_request") {
    if (label !== "ready") return none;
    return readyPlan(changed);
  }
  if (event === "workflow_dispatch") {
    if (ready) return readyPlan(changed);
    const specs = (inputs.specs ?? "").trim().split(/\s+/).filter(Boolean);
    if (specs.some((s) => !/^[\w./-]+$/.test(s))) throw new Error("specs: only spec file paths, space separated");
    const repeat = Number((inputs.repeat ?? "").trim() || 20);
    if (!Number.isInteger(repeat) || repeat < 1 || repeat > MAX_REPEAT) throw new Error(`repeat: a whole number from 1 to ${MAX_REPEAT}`);
    const browsers = (inputs.browsers ?? "").trim().split(/\s+/).filter(Boolean);
    if (browsers.some((b) => !ENGINES.includes(b))) throw new Error(`browsers: any of ${ENGINES.join(", ")}`);
    return { skip: false, specs: specs.join(" "), repeat, browsers: browsers.join(" ") || "webkit", repeat2: 0, browsers2: "", images: BOTH };
  }
  // CORE-554: a night with no new commit on dev tests the same code as the night before.
  if (!devChanged && dayOfWeek !== 0) return none;
  // CORE-554: the newer runner image is measured on Sundays and on manual runs only; other nights and ready runs use the pinned one.
  // Sunday: the deep weekly audit, 20× on all three engines (CORE-450 E3). Other nights: WebKit 3×.
  if (dayOfWeek === 0) return { skip: false, specs: "", repeat: 20, browsers: ENGINES.join(" "), repeat2: 0, browsers2: "", images: BOTH };
  return { skip: false, specs: "", repeat: 3, browsers: "webkit", repeat2: 0, browsers2: "", images: PINNED };
}

function readyPlan(changed) {
  const specs = changed.filter((f) => SPEC_RE.test(f)).map((f) => f.replace(/^apps\/pwa\//, ""));
  // No spec changed (config, helper or workflow): every spec can be affected, so the whole suite.
  return { skip: false, specs: specs.join(" "), repeat: 10, browsers: "webkit", repeat2: 3, browsers2: "chromium firefox", images: PINNED };
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const { EVENT, LABEL, INPUT_SPECS, INPUT_REPEAT, INPUT_BROWSERS, INPUT_READY, DEV_CHANGED, GITHUB_OUTPUT } = process.env;
  const ready = INPUT_READY === "true";
  let changed = [];
  if (EVENT === "pull_request" || ready) {
    const base = execFileSync("git", ["merge-base", "origin/dev", "HEAD"], { encoding: "utf-8" }).trim();
    changed = execFileSync("git", ["diff", "--name-only", base, "HEAD"], { encoding: "utf-8" }).split("\n").filter(Boolean);
  }
  const plan = huntPlan({
    event: EVENT,
    changed,
    ready,
    label: LABEL ?? "",
    dayOfWeek: new Date().getUTCDay(),
    devChanged: DEV_CHANGED !== "false",
    inputs: { specs: INPUT_SPECS, repeat: INPUT_REPEAT, browsers: INPUT_BROWSERS },
  });
  console.log(
    plan.skip
      ? "No hunt: a plain push does not start one (CORE-450). Add the ready label or run pnpm hunt."
      : `Hunting: ${plan.specs || "whole suite"} × ${plan.repeat} on ${plan.browsers}${plan.repeat2 ? `, then × ${plan.repeat2} on ${plan.browsers2}` : ""}`,
  );
  if (GITHUB_OUTPUT)
    appendFileSync(
      GITHUB_OUTPUT,
      `skip=${plan.skip}\nimages=${JSON.stringify(plan.images)}\nspecs=${plan.specs}\nrepeat=${plan.repeat}\nbrowsers=${plan.browsers}\nrepeat2=${plan.repeat2}\nbrowsers2=${plan.browsers2}\n`,
    );
}
