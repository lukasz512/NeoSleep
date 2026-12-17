// The Copilot agent environment (CORE-544) is a second copy of the CI setup, so it can
// drift without anyone noticing. These tests keep the two in step.
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";

const read = (path) => readFileSync(new URL(`../../${path}`, import.meta.url), "utf-8");
const ci = () => read(".github/workflows/ci.yml");
const setup = () => read(".github/workflows/copilot-setup-steps.yml");
const builds = (yml) => [...yml.matchAll(/pnpm --filter (\S+) build\b/g)].map((m) => m[1]);

test("@CORE-544 AC1 the agent environment matches CI: packages, runner, Postgres, migrations", () => {
  const yml = setup();
  // GitHub only picks the job up under this exact name.
  assert.match(yml, /^ {2}copilot-setup-steps:$/m);
  const firstJobBuilds = builds(ci().split(/^ {2}[\w-]+:$/m).find((part) => part.includes("pnpm -r lint")));
  assert.ok(firstJobBuilds.length >= 4);
  for (const pkg of firstJobBuilds) assert.ok(builds(yml).includes(pkg), `missing build of ${pkg}`);
  assert.match(yml, /runs-on: ubuntu-24\.04/);
  assert.match(yml, /image: postgres:15\b/);
  assert.match(yml, /pnpm --filter @neo\/api migrate/);
});

test("@CORE-544 AC2 settings reach the session through GITHUB_ENV and use no secrets", () => {
  const yml = setup();
  // A job-level env block is ignored for the agent session.
  assert.doesNotMatch(yml, /^ {4}env:/m);
  for (const name of ["DATABASE_URL", "DEFAULT_TENANT_SLUG", "SESSION_SECRET"]) {
    assert.match(yml, new RegExp(`${name}=\\S+`));
  }
  assert.match(yml, />> "\$GITHUB_ENV"/);
  assert.doesNotMatch(yml, /secrets\./);
});

test("@CORE-544 AC3 the repo instructions name the rules and the checks", () => {
  const md = read(".github/copilot-instructions.md");
  for (const needle of [
    "packages/i18n/en.json",
    "apps/api/migrations",
    "No `any`",
    "English only",
    "pnpm -r lint",
    "pnpm -r typecheck",
    "pnpm -r test",
    "patient data",
  ]) {
    assert.ok(md.includes(needle), `instructions miss: ${needle}`);
  }
});
