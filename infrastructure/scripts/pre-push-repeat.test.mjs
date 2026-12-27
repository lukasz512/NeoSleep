import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";

const hook = readFileSync(fileURLToPath(new URL("../../.husky/pre-push", import.meta.url)), "utf8");

test("@CORE-517 AC1 a new spec importing ./credentials is dropped from the harness repeat-run", () => {
  const filter = hook.match(/HARNESS_E2E=""[\s\S]*?NEW_E2E="\$HARNESS_E2E"/)?.[0] ?? "";
  // CORE-616: a spec aimed at the web app (localhost:5174) is dropped too, so the pattern is an alternation.
  assert.match(filter, /if ! grep -qE 'from "\\\.\/credentials"\|localhost:5174'/);
  assert.ok(hook.indexOf('NEW_E2E="$HARNESS_E2E"') < hook.indexOf("repeating them 3x in parallel"));
});

test("@CORE-517 AC2 the remaining specs are still repeated 3x in parallel", () => {
  assert.match(hook, /--repeat-each=3 --workers=4 \$NEW_E2E/);
});
