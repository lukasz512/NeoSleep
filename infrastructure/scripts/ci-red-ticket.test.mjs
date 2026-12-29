// Red CI on dev files its own ticket (CORE-731). Run: node --test infrastructure/scripts/ci-red-ticket.test.mjs
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { failureSignature, failureLines, shouldFile, openTicketFor, ticketPayload, fileTicket } from "./ci-red-ticket.mjs";

const LOG = [
  "test\tTest — infrastructure scripts (blocking)\t2026-12-27T15:10:07.8565970Z not ok 5 - @CORE-547 AC1 pnpm audit reports no high or critical advisory",
  "test\tTest — infrastructure scripts (blocking)\t2026-12-27T15:10:07.8565970Z     not ok 1 - nested detail is ignored",
  "test\tTest — infrastructure scripts (blocking)\t2026-12-27T15:10:07.8981644Z # fail 1",
].join("\n");

test("@CORE-731 AC2 the signature is the failed step plus the failing tests, stable across runs and numbering", () => {
  const lines = failureLines(LOG);
  assert.deepEqual(lines, ["@CORE-547 AC1 pnpm audit reports no high or critical advisory"]);
  const a = failureSignature(["Test — infrastructure scripts (blocking)"], lines);
  const b = failureSignature(["Test — infrastructure scripts (blocking)"], failureLines(LOG.replace("not ok 5", "not ok 9")));
  assert.equal(a, b);
  assert.match(a, /^ci-red:[0-9a-f]{10}$/);
  assert.notEqual(a, failureSignature(["Test — api"], lines));
});

test("@CORE-731 AC2 one red run alone files nothing; the same failure twice in a row does", () => {
  assert.equal(shouldFile({ current: "ci-red:aaa", previous: null }), false);
  assert.equal(shouldFile({ current: "ci-red:aaa", previous: "ci-red:bbb" }), false);
  assert.equal(shouldFile({ current: "ci-red:aaa", previous: "ci-red:aaa" }), true);
  assert.equal(shouldFile({ current: null, previous: null }), false);
});

test("@CORE-731 AC3 an open ticket with the signature stops a second one; a closed one does not", () => {
  const items = [
    { key: "CORE-1", status: "done", title: "CI red on dev: x [ci-red:aaa]" },
    { key: "CORE-2", status: "backlog", title: "CI red on dev: y [ci-red:bbb]" },
  ];
  assert.equal(openTicketFor(items, "ci-red:bbb")?.key, "CORE-2");
  assert.equal(openTicketFor(items, "ci-red:aaa"), null);
});

test("@CORE-731 AC1 the ticket is filed for CORE with the signature in the title and a short body", () => {
  const p = ticketPayload({ steps: ["Test — x"], lines: ["a test"], sig: "ci-red:aaa", runUrl: "https://github.com/o/r/actions/runs/1" });
  assert.equal(p.team, "CORE");
  assert.match(p.title, /\[ci-red:aaa\]$/);
  assert.ok(p.title.length <= 120);
  assert.ok(JSON.stringify(p).length < 1500);
  assert.match(p.problem, /actions\/runs\/1/);
});

test("@CORE-731 AC3 fileTicket looks for an open ticket first and posts only when none exists", async () => {
  const calls = [];
  const fetchImpl = (list) => async (url, init) => {
    calls.push(`${init.method} ${url.split("/work")[1]}`);
    if (init.method === "GET") return { ok: true, json: async () => ({ items: list }) };
    return { ok: true, json: async () => ({ item: { key: "CORE-9" } }) };
  };
  const config = { apiUrl: "https://api.example", agentToken: "t" };
  const payload = ticketPayload({ steps: ["s"], lines: [], sig: "ci-red:aaa", runUrl: "https://x" });
  assert.equal(await fileTicket({ payload, sig: "ci-red:aaa", config, fetchImpl: fetchImpl([{ key: "CORE-2", status: "backlog", title: "[ci-red:aaa]" }]) }), "CORE-2 already open");
  assert.deepEqual(calls.map((c) => c.split(" ")[0]), ["GET"]);
  assert.equal(await fileTicket({ payload, sig: "ci-red:aaa", config, fetchImpl: fetchImpl([]) }), "filed CORE-9");
});

test("@CORE-731 AC4 the workflow runs on dev CI failures only", () => {
  const yml = readFileSync(new URL("../../.github/workflows/ci-red-ticket.yml", import.meta.url), "utf-8");
  assert.match(yml, /workflows: \[CI\]/);
  assert.match(yml, /conclusion == 'failure'/);
  assert.match(yml, /head_branch == 'dev'/);
  assert.match(yml, /event != 'pull_request'/);
});
