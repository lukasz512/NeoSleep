import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { IDLE_WARN_DAYS, IDLE_RETURN_DAYS, WARN_MARK, decide, sweep } from "./board-sweep.mjs";

const DAY = 86_400_000;
const NOW = Date.parse("2026-12-12T12:00:00Z");
const ago = (days) => new Date(NOW - days * DAY).toISOString();
const config = { apiUrl: "https://api.example/", agentToken: "tok" };

/** A Needs Review card idle since `idle` days; `events` are its comments, newest last. */
const card = (key, idle, over = {}) => ({ key, status: "needs_review", labels: [], branch: `worktree-${key.toLowerCase()}`, status_changed_at: ago(idle), updated_at: ago(idle), events: [], ...over });

function board(items) {
  const calls = [];
  const fetchImpl = async (url, init = {}) => {
    const method = init.method ?? "GET";
    calls.push({ method, url, body: init.body ? JSON.parse(init.body) : null });
    const one = /\/items\/([A-Z]+-\d+)$/.exec(url);
    const json = url.includes("status=needs_review") ? { items } : one ? { item: items.find((i) => i.key === one[1]), events: items.find((i) => i.key === one[1]).events } : {};
    return { ok: true, status: 200, json: async () => json };
  };
  return { calls, run: (opts = {}) => sweep({ config, fetchImpl, now: NOW, hasOpenPr: async () => false, log: () => {}, ...opts }) };
}
const comments = (calls) => calls.filter((c) => c.method === "POST" && /comments$/.test(c.url));
const moves = (calls) => calls.filter((c) => c.method === "PATCH");

test("the thresholds are 14 days to warn and 7 more to return", () => {
  assert.equal(IDLE_WARN_DAYS, 14);
  assert.equal(IDLE_RETURN_DAYS, 7);
});

test("@CORE-454 AC3 a card idle 14 days gets one comment that says why and when it returns", async () => {
  const { calls, run } = board([card("CORE-1", 15), card("CORE-2", 13)]);
  await run();
  const posted = comments(calls);
  assert.equal(posted.length, 1);
  assert.match(posted[0].url, /CORE-1\/comments/);
  assert.ok(posted[0].body.body.startsWith(WARN_MARK));
  assert.match(posted[0].body.body, /14 days/);
  assert.match(posted[0].body.body, /Backlog/);
  assert.equal(moves(calls).length, 0);
});

test("@CORE-454 AC3 hold, ready-to-close and an open PR keep a card where it is", async () => {
  const { calls, run } = board([
    card("CORE-1", 40, { labels: ["hold"] }),
    card("CORE-2", 40, { labels: ["ready-to-close"] }),
    card("CORE-3", 40),
  ]);
  await run({ hasOpenPr: async (item) => item.key === "CORE-3" });
  assert.equal(calls.filter((c) => c.method !== "GET").length, 0);
});

test("@CORE-454 AC3 a card is not warned twice", async () => {
  const { calls, run } = board([card("CORE-1", 16, { events: [{ kind: "comment", body: `${WARN_MARK} idle`, created_at: ago(2) }] })]);
  await run();
  assert.equal(calls.filter((c) => c.method !== "GET").length, 0);
});

test("@CORE-454 AC4 7 days after the warning, with no activity, the card returns to Backlog with the reason", async () => {
  const { calls, run } = board([card("CORE-1", 22, { events: [{ kind: "comment", body: `${WARN_MARK} idle`, created_at: ago(8) }] })]);
  await run();
  const patch = moves(calls);
  assert.equal(patch.length, 1);
  assert.deepEqual(patch[0].body, { status: "backlog" });
  const reason = comments(calls).map((c) => c.body.body).join("\n");
  assert.match(reason, /Backlog/);
  assert.match(reason, /21 days/);
});

test("@CORE-454 AC4 activity after the warning starts the count again", async () => {
  const { calls, run } = board([
    card("CORE-1", 22, {
      events: [
        { kind: "comment", body: `${WARN_MARK} idle`, created_at: ago(9) },
        { kind: "comment", body: "still reviewing", created_at: ago(3) },
      ],
    }),
  ]);
  await run();
  assert.equal(calls.filter((c) => c.method !== "GET").length, 0, "idle is 3 days now");
});

test("@CORE-454 AC4 a warning younger than 7 days does not return the card", async () => {
  const { calls, run } = board([card("CORE-1", 30, { events: [{ kind: "comment", body: `${WARN_MARK} idle`, created_at: ago(5) }] })]);
  await run();
  assert.equal(moves(calls).length, 0);
});

test("the sweep runs daily from its own workflow with the agent token", () => {
  const yml = readFileSync(new URL("../../.github/workflows/board-sweep.yml", import.meta.url), "utf-8");
  assert.match(yml, /schedule:/);
  assert.match(yml, /board-sweep\.mjs/);
  assert.match(yml, /BOARD_AGENT_TOKEN/);
  assert.match(yml, /pull-requests: read/);
});

test("@CORE-454 AC3 a merged card is never swept, however long it waits", () => {
  for (const git_state of ["dev", "prod"]) assert.equal(decide({ labels: [], git_state, status_changed_at: "2020-01-01T00:00:00Z" }, [], Date.now()), null);
});
