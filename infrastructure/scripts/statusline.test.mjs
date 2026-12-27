import { test } from "node:test";
import assert from "node:assert/strict";
import { statusLine, formatDuration, ciLabel } from "./statusline.mjs";

const session = {
  model: { display_name: "Sonnet 5.5" },
  context_window: { used_percentage: 41.6 },
  cost: { total_cost_usd: 3.456, total_duration_ms: 4_500_000, total_lines_added: 120, total_lines_removed: 8 },
};

test("@CORE-695 AC6 the line shows all 8 metrics", () => {
  const line = statusLine(session, { branch: "worktree-core-695-artifact-system", ticket: "CORE-695", ci: "success" });
  for (const part of ["ctx 42%", "$3.46", "CORE-695", "worktree-core-695-artifact-system", "1h15", "Sonnet 5.5", "CI ✓", "+120/-8"]) {
    assert.ok(line.includes(part), `${part} in ${line}`);
  }
});

test("@CORE-695 AC7 with GitHub unreachable CI is unknown and the rest stays", () => {
  const line = statusLine(session, { branch: "b", ticket: "CORE-1", ci: "unknown" });
  assert.match(line, /CI \?/);
  assert.match(line, /ctx 42%/);
  assert.equal(ciLabel(undefined), "CI ?");
});

test("@CORE-695 AC6 missing session fields are left out, not invented", () => {
  assert.equal(statusLine({}, {}), "CI ?");
  assert.equal(formatDuration(59_000), "0m");
});
