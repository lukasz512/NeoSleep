import { test } from "node:test";
import assert from "node:assert/strict";
import { handoffPlan, tellBoard, fireWorker } from "./ci-failure-handoff.mjs";

test("a worker branch still in building goes back to approved for CI-fix mode", () => {
  assert.deepEqual(handoffPlan({ branch: "worker/core-12-x", status: "building", exhausted: false }), { comment: true, move: "approved" });
});

test("used-up attempts hand a building ticket to needs_review", () => {
  assert.deepEqual(handoffPlan({ branch: "worker/core-12-x", status: "building", exhausted: true }), { comment: true, move: "needs_review" });
});

test("@CORE-745 AC1 a session branch with an active ticket only gets the comment", () => {
  assert.deepEqual(handoffPlan({ branch: "worktree-core-12-x", status: "building", exhausted: false, idleMinutes: 5 }), { comment: true, move: null });
});

test("@CORE-745 AC2 a session branch whose ticket was idle for 30 min goes to approved", () => {
  assert.deepEqual(handoffPlan({ branch: "worktree-core-12-x", status: "building", exhausted: false, idleMinutes: 31 }), { comment: true, move: "approved" });
});

test("@CORE-745 AC3 the sweep moves an idle red ticket once and leaves an active one alone", async () => {
  const run = async (updated_at, status = "building") => {
    const calls = [];
    const fetchImpl = async (url, init) => {
      calls.push(init.method);
      return new Response(JSON.stringify({ item: { status, updated_at } }), { status: 200 });
    };
    const out = await tellBoard({ ticket: "CORE-12", branch: "worktree-core-12-x", body: "red", exhausted: false, config: { apiUrl: "https://api.test", agentToken: "t" }, fetchImpl, onlyIfMoves: true, now: Date.parse("2026-12-27T12:00:00Z") });
    return { out, calls };
  };
  assert.deepEqual((await run("2026-12-27T11:00:00Z")).calls, ["GET", "POST", "PATCH"]);
  assert.deepEqual((await run("2026-12-27T11:50:00Z")).calls, ["GET"]);
  assert.deepEqual((await run("2026-12-27T11:00:00Z", "approved")).calls, ["GET"]);
});

test("@CORE-745 AC4 the worker is fired only when both secrets exist", async () => {
  const calls = [];
  const fetchImpl = async (url, init) => (calls.push([url, init.headers.Authorization]), new Response("{}", { status: 200 }));
  assert.match(await fireWorker({ ticket: "CORE-12", fetchImpl }), /skipped/);
  assert.equal(calls.length, 0);
  assert.equal(await fireWorker({ url: "https://fire.test", token: "k", ticket: "CORE-12", fetchImpl }), "worker fired for CORE-12");
  assert.deepEqual(calls, [["https://fire.test", "Bearer k"]]);
});

test("a ticket outside building is not moved (the agent token may not)", () => {
  assert.deepEqual(handoffPlan({ branch: "worker/neo-3-x", status: "needs_review", exhausted: false }), { comment: true, move: null });
});

test("tellBoard comments with the agent token, then moves", async () => {
  const calls = [];
  const fetchImpl = async (url, init) => {
    calls.push({ url, method: init.method, header: init.headers["X-Agent-Token"], body: init.body && JSON.parse(init.body) });
    if (init.method === "GET") return new Response(JSON.stringify({ item: { key: "CORE-12", status: "building" } }), { status: 200 });
    return new Response(JSON.stringify({ item: { key: "CORE-12", status: "approved" }, event: {} }), { status: 200 });
  };
  const out = await tellBoard({ ticket: "CORE-12", branch: "worker/core-12-x", body: "red", exhausted: false, config: { apiUrl: "https://api.test", agentToken: "t" }, fetchImpl });
  assert.equal(out, "CORE-12: commented, → approved");
  assert.deepEqual(
    calls.map((c) => [c.method, c.url.replace("https://api.test/api/v1/platform/work", ""), c.header]),
    [
      ["GET", "/items/CORE-12", "t"],
      ["POST", "/items/CORE-12/comments", "t"],
      ["PATCH", "/items/CORE-12", "t"],
    ]
  );
  assert.deepEqual(calls[2].body, { status: "approved" });
});
