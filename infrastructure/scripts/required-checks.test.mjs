// required-checks: the ruleset's required status checks stay in step with the workflows (CORE-320).
// A required check that no job produces blocks every merge; a job that skips on pull_request
// satisfies the rule without running (a skipped required check counts as passed).
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

const GH = join(dirname(fileURLToPath(import.meta.url)), "../../.github");
const read = (p) => readFileSync(join(GH, p), "utf8");
const { required } = JSON.parse(read("required-checks.json"));

/** { jobId: block } for every top-level job of a workflow file (indent-based, no YAML dependency). */
function jobs(file) {
  const lines = read(`workflows/${file}`).split("\n");
  const start = lines.findIndex((l) => l === "jobs:");
  const out = {};
  let id = null;
  for (const line of lines.slice(start + 1)) {
    const m = line.match(/^ {2}([A-Za-z0-9_-]+):\s*$/);
    if (m) {
      id = m[1];
      out[id] = "";
    } else if (id) out[id] += line + "\n";
  }
  return out;
}

const all = { ...jobs("ci.yml"), ...jobs("security.yml") };
const PROMOTE_ONLY_SKIP = "github.event_name != 'pull_request' || github.head_ref != 'dev'";

test("every required check is produced by a job (job id = check name)", () => {
  for (const name of required) {
    assert.ok(all[name] !== undefined, `required check "${name}" has no job in ci.yml or security.yml`);
    assert.doesNotMatch(all[name], /^ {4}name:/m, `job "${name}" sets a display name, so the check context would differ`);
  }
});

test("a required job never skips its pull_request run, except the dev to prod promote PR", () => {
  for (const name of required) {
    const jobIf = all[name].match(/^ {4}if:\s*(.+)$/m)?.[1];
    if (!jobIf) continue;
    assert.equal(jobIf.trim(), PROMOTE_ONLY_SKIP, `job "${name}" has an if: that can skip a work-branch PR run: ${jobIf}`);
  }
});

test("required checks have no duplicates", () => {
  assert.equal(new Set(required).size, required.length);
});
