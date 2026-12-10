import { test } from "node:test";
import assert from "node:assert/strict";
import { alertKind, buildMessage, runAlert } from "./outage-alert.mjs";

const ENV = {
  TELEGRAM_BOT_TOKEN: "t",
  TELEGRAM_CHAT_ID: "42",
  RESEND_API_KEY: "k",
  RESEND_FROM_EMAIL: "alerts@mail.example.com",
  ALERT_EMAIL_TO: "me@example.com",
};

function recorder(status = 200) {
  const calls = [];
  const fetchFn = async (url, init) => {
    calls.push({ url, body: JSON.parse(init.body) });
    return { ok: status < 400, status };
  };
  return { calls, fetchFn };
}

test("@CORE-435 AC4: a failure after a healthy run sends Telegram and email naming env and status", async () => {
  const { calls, fetchFn } = recorder();
  const r = await runAlert({ status: "down", previous: "success", target: "prod", http: "503", runUrl: "https://gh/run/1" }, ENV, fetchFn);
  assert.equal(r.kind, "down");
  assert.equal(calls.length, 2);
  const telegram = calls.find((c) => new URL(c.url).hostname === "api.telegram.org");
  const email = calls.find((c) => new URL(c.url).hostname === "api.resend.com");
  assert.match(telegram.body.text, /PROD is DOWN/);
  assert.match(telegram.body.text, /HTTP 503/);
  assert.equal(telegram.body.chat_id, "42");
  assert.match(email.body.subject, /PROD is DOWN/);
  assert.deepEqual(email.body.to, ["me@example.com"]);
});

test("@CORE-435 AC4: the very first run (no previous run) also alerts", () => {
  assert.equal(alertKind("down", "none"), "down");
});

test("@CORE-435 AC5: a run that keeps failing does not message again", async () => {
  const { calls, fetchFn } = recorder();
  const r = await runAlert({ status: "down", previous: "failure", target: "prod", http: "503" }, ENV, fetchFn);
  assert.equal(r.kind, null);
  assert.equal(calls.length, 0);
});

test("@CORE-435 AC6: recovery after a failure sends one 'back' message; a healthy run after a healthy run is silent", async () => {
  const { calls, fetchFn } = recorder();
  const r = await runAlert({ status: "up", previous: "failure", target: "dev", http: "200" }, ENV, fetchFn);
  assert.equal(r.kind, "recovered");
  assert.equal(calls.length, 2);
  assert.match(buildMessage("recovered", { target: "dev" }).text, /DEV is back/);
  assert.equal(alertKind("up", "success"), null);
});

test("@CORE-435 AC7: missing secrets or a failing channel never throws", async () => {
  const none = await runAlert({ status: "down", previous: "success", target: "prod", http: "503" }, {}, recorder().fetchFn);
  assert.equal(none.telegram.sent, false);
  assert.equal(none.email.sent, false);
  const boom = async () => {
    throw new Error("network down");
  };
  const r = await runAlert({ status: "down", previous: "success", target: "prod", http: "503" }, ENV, boom);
  assert.equal(r.telegram.sent, false);
  assert.match(r.telegram.reason, /network down/);
  const bad = await runAlert({ status: "down", previous: "success", target: "prod", http: "503" }, ENV, recorder(500).fetchFn);
  assert.equal(bad.email.sent, false);
});
