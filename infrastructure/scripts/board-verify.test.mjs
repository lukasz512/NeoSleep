import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import {
  OPTIONAL_WORKFLOWS,
  REQUIRED_WORKFLOWS,
  acceptanceCriteria,
  commitChecks,
  commitRuns,
  evidenceUrl,
  overallState,
  pendingItems,
  postResult,
  resultRows,
  verifyPending,
  voidRun,
  workflowCheck,
} from "./board-verify.mjs";

const config = { apiUrl: "https://api.example/", agentToken: "tok" };
const run = (name, conclusion, extra = {}) => ({
  name,
  status: conclusion ? "completed" : "in_progress",
  conclusion,
  html_url: `https://github.com/o/r/actions/runs/${extra.id ?? 1}`,
  run_attempt: 1,
  ...extra,
});

test("acceptance criteria: one per bullet, markers stripped", () => {
  assert.deepEqual(acceptanceCriteria("- [ ] First\n* [x] Second\n3. Third\n\nplain line"), ["First", "Second", "Third", "plain line"]);
  assert.deepEqual(acceptanceCriteria(null), []);
});

test("@CORE-329 AC4 result rows carry one row per criterion and check, each with its own status", () => {
  const ok = [{ name: "CI", outcome: "pass" }, { name: "smoke", outcome: "pass" }];
  assert.deepEqual(resultRows("- A\n- B", ok), [
    { ac: "A", test: "CI", status: "pass" },
    { ac: "A", test: "smoke", status: "pass" },
    { ac: "B", test: "CI", status: "pass" },
    { ac: "B", test: "smoke", status: "pass" },
  ]);
  const mixed = [{ name: "CI", outcome: "pass" }, { name: "smoke", outcome: "fail" }, { name: "deploy", outcome: "wait" }];
  assert.deepEqual(resultRows("A", mixed).map((r) => r.status), ["pass", "fail", "skipped"]);
  const red = [{ name: "CI", outcome: "fail" }];
  assert.equal(resultRows("", red)[0].status, "fail");
  assert.equal(resultRows("", red)[0].ac, "Ticket checks");
});

test("only pending tickets are picked up, with the agent token", async () => {
  let seen;
  const fetchImpl = async (url, init) => {
    seen = { url, headers: init.headers };
    return { ok: true, status: 200, json: async () => ({ items: [{ key: "CORE-1", verify_state: "pending" }, { key: "CORE-2", verify_state: "pass" }] }) };
  };
  const items = await pendingItems({ config, fetchImpl });
  assert.deepEqual(items.map((i) => i.key), ["CORE-1"]);
  assert.equal(seen.url, "https://api.example/api/v1/platform/work/items?status=verifying");
  assert.equal(seen.headers["X-Agent-Token"], "tok");
});

test("a board API without the verifying status yields no work; other errors throw", async () => {
  const unknown = async () => ({ ok: false, status: 400, json: async () => ({ error: "unknown status" }) });
  assert.deepEqual(await pendingItems({ config, fetchImpl: unknown }), []);

  const boom = async () => ({ ok: false, status: 500, json: async () => ({ error: "x" }) });
  await assert.rejects(pendingItems({ config, fetchImpl: boom }), /500/);

  const otherBadRequest = async () => ({ ok: false, status: 400, json: async () => ({ error: "bad token" }) });
  await assert.rejects(pendingItems({ config, fetchImpl: otherBadRequest }), /400/);
});

test("posts the result; a 409 is skipped, other errors throw", async () => {
  const item = { key: "CORE-1", done_when: "- A" };
  const checks = [{ name: "tests", outcome: "pass" }];
  let body;
  const okFetch = async (url, init) => {
    body = JSON.parse(init.body);
    assert.ok(url.endsWith("/items/CORE-1/verify-result"));
    return { ok: true, status: 200, json: async () => ({ item }) };
  };
  await postResult({ item, state: "pass", runUrl: "https://ci/1", checks, config, fetchImpl: okFetch });
  assert.deepEqual(body, { state: "pass", run_url: "https://ci/1", results: [{ ac: "A", test: "tests", status: "pass" }] });

  const conflict = async () => ({ ok: false, status: 409, json: async () => ({}) });
  assert.deepEqual(await postResult({ item, state: "pass", runUrl: "https://ci/1", checks, config, fetchImpl: conflict }), { skipped: true });

  const boom = async () => ({ ok: false, status: 500, json: async () => ({ error: "x" }) });
  await assert.rejects(postResult({ item, state: "pass", runUrl: "https://ci/1", checks, config, fetchImpl: boom }), /500/);
});

// CORE-300 D2: the verdict comes from the runs GitHub already has for the dev commit.
test("a workflow's verdict: green passes, red fails, unfinished or missing waits", () => {
  assert.deepEqual(workflowCheck("CI", [run("CI", "success")]), { name: "CI", outcome: "pass", url: "https://github.com/o/r/actions/runs/1" });
  assert.equal(workflowCheck("CI", [run("CI", "failure")]).outcome, "fail");
  assert.equal(workflowCheck("CI", [run("CI", "timed_out")]).outcome, "fail");
  assert.equal(workflowCheck("CI", [run("CI", null)]).outcome, "wait");
  assert.deepEqual(workflowCheck("CI", []), { name: "CI", outcome: "wait" });
  assert.deepEqual(workflowCheck("CI", [run("Security", "failure")]), { name: "CI", outcome: "wait" });
});

test("a cancelled or skipped run says nothing; a red run beats a green or running one", () => {
  assert.equal(workflowCheck("CI", [run("CI", "cancelled")]).outcome, "wait");
  assert.equal(workflowCheck("CI", [run("CI", "skipped"), run("CI", "success", { id: 2 })]).outcome, "pass");
  assert.equal(workflowCheck("CI", [run("CI", "success"), run("CI", "failure", { id: 2 })]).outcome, "fail");
  assert.equal(workflowCheck("CI", [run("CI", null), run("CI", "failure", { id: 2 })]).outcome, "fail");
  assert.equal(workflowCheck("CI", [run("CI", "success"), run("CI", null, { id: 2 })]).outcome, "wait");
});

test("a re-run of the same CI run is a new piece of evidence", () => {
  assert.equal(workflowCheck("CI", [run("CI", "failure", { run_attempt: 2 })]).url, "https://github.com/o/r/actions/runs/1/attempts/2");
});

test("a deploy workflow is a check only when it ran for the commit", () => {
  const [ci, smoke] = REQUIRED_WORKFLOWS;
  const green = [run(ci, "success"), run(smoke, "success", { id: 2 })];
  assert.deepEqual(commitChecks(green).map((c) => c.name), [ci, smoke]);
  assert.equal(overallState(commitChecks(green)), "pass");

  const deploying = [...green, run(OPTIONAL_WORKFLOWS[0], null, { id: 3 })];
  assert.equal(overallState(commitChecks(deploying)), "wait");
  const deployFailed = [...green, run(OPTIONAL_WORKFLOWS[1], "failure", { id: 4 })];
  assert.equal(overallState(commitChecks(deployFailed)), "fail");
  assert.equal(overallState(commitChecks([run(ci, "success")])), "wait");
});

test("the overall state: error beats fail beats wait beats pass", () => {
  const c = (outcome) => ({ name: outcome, outcome });
  assert.equal(overallState([c("pass"), c("error"), c("fail")]), "error");
  assert.equal(overallState([c("fail"), c("wait")]), "fail");
  assert.equal(overallState([c("pass"), c("wait")]), "wait");
  assert.equal(overallState([c("pass")]), "pass");
  assert.equal(overallState([]), "error");
});

test("the reported run is the red one for a fail, the first check's for a pass", () => {
  const checks = [{ name: "CI", outcome: "pass", url: "https://ci/1" }, { name: "smoke", outcome: "fail", url: "https://ci/2" }];
  assert.equal(evidenceUrl(checks, "fail"), "https://ci/2");
  assert.equal(evidenceUrl(checks, "pass"), "https://ci/1");
  assert.equal(evidenceUrl([{ name: "CI", outcome: "wait" }], "wait"), null);
});

test("GitHub runs are read for the commit; anything but a clean list throws", async () => {
  let seen;
  const ok = async (url, init) => {
    seen = { url, auth: init.headers.Authorization };
    return { ok: true, status: 200, json: async () => ({ workflow_runs: [run("CI", "success")] }) };
  };
  const runs = await commitRuns({ repo: "o/r", sha: "abc", token: "t", fetchImpl: ok });
  assert.equal(runs.length, 1);
  assert.equal(seen.url, "https://api.github.com/repos/o/r/actions/runs?head_sha=abc&per_page=100");
  assert.equal(seen.auth, "Bearer t");
  await assert.rejects(commitRuns({ repo: "o/r", sha: "abc", token: "t", fetchImpl: async () => ({ ok: false, status: 403, json: async () => ({}) }) }), /403/);
  await assert.rejects(commitRuns({ repo: "o/r", sha: "abc", token: "t", fetchImpl: async () => ({ ok: true, status: 200, json: async () => ({}) }) }), /200/);
});

const pendingFetch = (posts) => async (url, init = {}) => {
  if (init.method === "POST") posts.push({ url, body: JSON.parse(init.body) });
  return { ok: true, status: 200, json: async () => ({ items: [{ key: "CORE-1", verify_state: "pending", done_when: "- A" }] }) };
};
const verify = (posts, runChecks) => verifyPending({ config, runChecks, fetchImpl: pendingFetch(posts), log: () => {} });

test("checks that cannot be read report nothing to the board", async () => {
  const posts = [];
  const out = await verify(posts, async () => {
    throw new Error("GitHub runs → 403");
  });
  assert.equal(out.state, "error");
  assert.deepEqual(posts, []);
  assert.equal((await verify(posts, () => [{ name: "CI", outcome: "error" }])).state, "error");
  assert.deepEqual(posts, []);
});

test("an unfinished check reports nothing: the ticket waits in Verifying", async () => {
  const posts = [];
  const out = await verify(posts, () => [{ name: "CI", outcome: "pass", url: "https://ci/1" }, { name: "smoke", outcome: "wait" }]);
  assert.equal(out.state, "wait");
  assert.deepEqual(out.reported, []);
  assert.deepEqual(posts, []);
});

test("a red CI run is reported as fail with that run's link, per ticket", async () => {
  const posts = [];
  const out = await verify(posts, () => [{ name: "CI", outcome: "fail", url: "https://ci/9" }, { name: "smoke", outcome: "wait" }]);
  assert.equal(out.state, "fail");
  assert.deepEqual(out.reported, ["CORE-1"]);
  assert.equal(posts[0].body.state, "fail");
  assert.equal(posts[0].body.run_url, "https://ci/9");
  assert.deepEqual(posts[0].body.results, [
    { ac: "A", test: "CI", status: "fail" },
    { ac: "A", test: "smoke", status: "skipped" },
  ]);
});

test("no pending ticket: the checks are not read at all", async () => {
  let ran = false;
  const fetchImpl = async () => ({ ok: true, status: 200, json: async () => ({ items: [] }) });
  const out = await verifyPending({ config, runChecks: () => { ran = true; return []; }, fetchImpl, log: () => {} });
  assert.equal(ran, false);
  assert.equal(out.state, null);
});

// CORE-388 AC5: after a green post-merge verify the agent closes the tickets a session vouched for.
const SHA = "c".repeat(40);
const ready = (key, over = {}) => ({
  key,
  verify_state: "pending",
  done_when: "- A",
  labels: ["ready-to-close"],
  git_sha: SHA,
  ...over,
});
const closeFetch = (calls, { verifying = [], done = [] } = {}) => async (url, init = {}) => {
  const method = init.method ?? "GET";
  calls.push({ method, url, body: init.body ? JSON.parse(init.body) : null });
  const json = url.includes("status=verifying") ? { items: verifying } : url.includes("status=done") ? { items: done } : { items: [], item: {} };
  return { ok: true, status: 200, json: async () => json };
};
const closeRun = (calls, state, opts, sha = SHA) =>
  verifyPending({
    config,
    sha,
    runChecks: () => [{ name: "CI", outcome: state, url: "https://ci/1" }],
    fetchImpl: closeFetch(calls, opts),
    log: () => {},
  });

test("@CORE-388 AC5 a green verify closes the ticket a session marked ready-to-close, with evidence", async () => {
  const calls = [];
  await closeRun(calls, "pass", { verifying: [ready("CORE-1"), ready("CORE-2", { labels: [] })] });
  const patches = calls.filter((c) => c.method === "PATCH");
  assert.equal(patches.length, 1);
  assert.match(patches[0].url, /items\/CORE-1$/);
  assert.equal(patches[0].body.status, "done");
  assert.equal(patches[0].body.evidence.ci_sha, SHA);
  assert.equal(Object.keys(patches[0].body.evidence.checklist).length, 7);
});

test("@CORE-388 AC5 red run reopens closed ticket", async () => {
  const calls = [];
  await closeRun(calls, "fail", { verifying: [ready("CORE-1")], done: [ready("CORE-7", { verify_state: "pass", status_changed_at: new Date().toISOString() }), ready("CORE-8", { status_changed_at: "2020-01-01T00:00:00Z" })] });
  const patches = calls.filter((c) => c.method === "PATCH");
  assert.equal(patches.length, 1);
  assert.match(patches[0].url, /items\/CORE-7$/);
  assert.equal(patches[0].body.status, "needs_review");
  assert.ok(calls.some((c) => c.method === "POST" && /CORE-7\/comments/.test(c.url)));
});

// CORE-454 AC1/AC2: a merged card nobody marked closes itself when the board already holds its proof.
const proven = (key, over = {}) => ({
  key,
  verify_state: "pending",
  done_when: "- A",
  labels: [],
  git_sha: SHA,
  ac_map: [{ ac: "AC1", tests: [{ name: "t", file: "t.spec.ts", status: "pass" }] }],
  links: [{ kind: "artifact", url: "https://claude.ai/artifact/x" }],
  before_after: "Before: x. After: y.",
  ...over,
});
const mergeFetch = (calls, items, events = {}) => async (url, init = {}) => {
  const method = init.method ?? "GET";
  calls.push({ method, url, body: init.body ? JSON.parse(init.body) : null });
  const one = /\/items\/([A-Z]+-\d+)$/.exec(url);
  const json = url.includes("status=verifying") ? { items } : url.includes("status=done") ? { items: [] } : one ? { item: items.find((i) => i.key === one[1]), events: events[one[1]] ?? [] } : {};
  return { ok: true, status: 200, json: async () => json };
};
const mergeRun = (calls, items, events) =>
  verifyPending({ config, sha: SHA, runChecks: () => [{ name: "CI", outcome: "pass", url: "https://ci/1" }], fetchImpl: mergeFetch(calls, items, events), log: () => {} });

test("@CORE-454 AC1 a green verify marks and closes an unmarked card whose board data meets the Definition of Done", async () => {
  const calls = [];
  await mergeRun(calls, [proven("CORE-1")]);
  const patches = calls.filter((c) => c.method === "PATCH");
  assert.deepEqual(patches[0].body, { ready_to_close: true });
  assert.equal(patches[1].body.status, "done");
  assert.equal(patches[1].body.evidence.ci_sha, SHA);
});

test("@CORE-454 AC2 a card with a gap is not closed; one comment lists the gaps, not a second one", async () => {
  const calls = [];
  const gap = proven("CORE-2", { links: [], before_after: "" });
  await mergeRun(calls, [gap, proven("CORE-3", { labels: ["hold"] })]);
  assert.equal(calls.filter((c) => c.method === "PATCH").length, 0);
  const comments = calls.filter((c) => c.method === "POST" && /comments$/.test(c.url));
  assert.equal(comments.length, 1, "hold is deliberate and gets no comment");
  assert.match(comments[0].url, /CORE-2\/comments/);
  assert.match(comments[0].body.body, /Not closed on merge/);
  assert.match(comments[0].body.body, /handover/);

  const again = [];
  await mergeRun(again, [gap], { "CORE-2": [{ kind: "comment", body: "Not closed on merge: 1 item missing" }] });
  assert.equal(again.filter((c) => c.method === "POST" && /comments$/.test(c.url)).length, 0);
});

// CORE-454 AC6: cards verified before this rule existed close too, with nothing waiting for verification.
const queueFetch = (calls, queue) => {
  const base = mergeFetch(calls, queue);
  return async (url, init = {}) => {
    if (url.includes("status=needs_review")) return { ok: true, status: 200, json: async () => ({ items: queue }) };
    if (url.includes("status=verifying")) return { ok: true, status: 200, json: async () => ({ items: [] }) };
    return base(url, init);
  };
};
const queueRun = (calls, queue, outcome = "pass") =>
  verifyPending({ config, sha: SHA, runChecks: () => [{ name: "CI", outcome, url: "https://ci/1" }], fetchImpl: queueFetch(calls, queue), log: () => {} });

test("@CORE-454 AC6 a green run closes proven Needs Review cards verified earlier, a red one does not", async () => {
  const queue = [proven("CORE-4", { verify_state: "pass" }), proven("CORE-5", { verify_state: "fail" }), proven("CORE-6", { verify_state: "pass", labels: ["hold"] })];
  const calls = [];
  await queueRun(calls, queue);
  const patches = calls.filter((c) => c.method === "PATCH");
  assert.deepEqual(patches.map((c) => c.url.split("/").pop()), ["CORE-4", "CORE-4"]);
  assert.equal(patches[1].body.status, "done");

  const red = [];
  await queueRun(red, queue, "fail");
  assert.equal(red.filter((c) => c.method === "PATCH").length, 0);
});

test("@CORE-454 AC2 verification rows are not tests: a card with no story test stays open", async () => {
  const calls = [];
  const rows = [{ ac: "A", tests: [{ name: "CI", file: "CI", status: "pass" }] }];
  await mergeRun(calls, [proven("CORE-9", { ac_map: rows })]);
  assert.equal(calls.filter((c) => c.method === "PATCH").length, 0);
});

test("@CORE-454 AC6 a card reopened or sent back for rework is not closed again", async () => {
  for (const event of [{ kind: "status", from_status: "done", to_status: "needs_review" }, { kind: "status", from_status: "needs_review", to_status: "building" }]) {
    const calls = [];
    await mergeRun(calls, [proven("CORE-1")], { "CORE-1": [event] });
    assert.equal(calls.filter((c) => c.method === "PATCH").length, 0);
  }
});

test("voiding a run posts its url to the board", async () => {
  let seen;
  const fetchImpl = async (url, init) => {
    seen = { url, method: init.method, body: JSON.parse(init.body) };
    return { ok: true, status: 200, json: async () => ({ voided: ["CORE-1"], canceled: ["CORE-2"], kept: [] }) };
  };
  const out = await voidRun({ runUrl: "https://ci/1", config, fetchImpl });
  assert.deepEqual(seen, { url: "https://api.example/api/v1/platform/work/verify-runs/void", method: "POST", body: { run_url: "https://ci/1" } });
  assert.deepEqual(out.canceled, ["CORE-2"]);
});

// The names are matched as text, so a renamed workflow would make every ticket wait forever.
test("every workflow the verdict reads exists under that name, and re-triggers the verify run", () => {
  const dir = new URL("../../.github/workflows/", import.meta.url);
  const names = ["ci.yml", "post-deploy-smoke.yml", "deploy-pwa.yml", "deploy-api.yml"].map((f) => /^name: (.+)$/m.exec(readFileSync(new URL(f, dir), "utf-8"))[1].trim());
  for (const name of [...REQUIRED_WORKFLOWS, ...OPTIONAL_WORKFLOWS]) assert.ok(names.includes(name), `${name} is not a workflow name`);
  const verifyYml = readFileSync(new URL("board-verify.yml", dir), "utf-8");
  for (const name of REQUIRED_WORKFLOWS) assert.ok(verifyYml.includes(`"${name}"`), `board-verify.yml is not triggered by ${name}`);
  assert.match(verifyYml, /actions: read/);
});
