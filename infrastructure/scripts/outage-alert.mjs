#!/usr/bin/env node
// Outage alert (CORE-435): called by keep-api-warm.yml after each health ping.
// Sends a Telegram message and an email when an environment goes down, and once
// more when it recovers. A run that keeps failing stays quiet, so a long outage
// is one alert, not one every 10 minutes.
//
//   node outage-alert.mjs --target prod --status down|up --http 503 --previous success|failure|none --run-url <url>
//
// Env: TELEGRAM_BOT_TOKEN, TELEGRAM_CHAT_ID, RESEND_API_KEY, RESEND_FROM_EMAIL, ALERT_EMAIL_TO.
// Missing secrets only warn (AC7): the alert must never be the thing that breaks the workflow.

import { pathToFileURL } from "node:url";

/** @returns {"down" | "recovered" | null} */
export function alertKind(status, previous) {
  if (status === "down") return previous === "failure" ? null : "down";
  if (status === "up") return previous === "failure" ? "recovered" : null;
  return null;
}

export function buildMessage(kind, { target, http, runUrl }) {
  const env = target.toUpperCase();
  const head = kind === "down" ? `🔴 NeoSleep API ${env} is DOWN` : `🟢 NeoSleep API ${env} is back`;
  const detail = kind === "down" ? `Health check returned HTTP ${http || "no response"}.` : "Health check is passing again.";
  return { subject: head, text: [head, detail, runUrl ? `Run: ${runUrl}` : ""].filter(Boolean).join("\n") };
}

export async function sendTelegram(fetchFn, { token, chatId, text }) {
  if (!token || !chatId) return { sent: false, reason: "TELEGRAM_BOT_TOKEN / TELEGRAM_CHAT_ID not set" };
  const res = await fetchFn(`https://api.telegram.org/bot${token}/sendMessage`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ chat_id: chatId, text }),
  });
  return res.ok ? { sent: true } : { sent: false, reason: `Telegram HTTP ${res.status}` };
}

export async function sendEmail(fetchFn, { apiKey, from, to, subject, text }) {
  if (!apiKey || !from || !to) return { sent: false, reason: "RESEND_API_KEY / RESEND_FROM_EMAIL / ALERT_EMAIL_TO not set" };
  const res = await fetchFn("https://api.resend.com/emails", {
    method: "POST",
    headers: { Authorization: `Bearer ${apiKey}`, "Content-Type": "application/json" },
    body: JSON.stringify({ from, to: [to], subject, text }),
  });
  return res.ok ? { sent: true } : { sent: false, reason: `Resend HTTP ${res.status}` };
}

/** Never throws: each channel failing only produces a warning. Returns what happened per channel. */
export async function runAlert({ status, previous, target, http, runUrl }, env, fetchFn = fetch) {
  const kind = alertKind(status, previous);
  if (!kind) return { kind: null, telegram: null, email: null };
  const { subject, text } = buildMessage(kind, { target, http, runUrl });
  const safe = (p) => p.catch((err) => ({ sent: false, reason: String(err?.message ?? err) }));
  const [telegram, email] = await Promise.all([
    safe(sendTelegram(fetchFn, { token: env.TELEGRAM_BOT_TOKEN, chatId: env.TELEGRAM_CHAT_ID, text })),
    safe(sendEmail(fetchFn, { apiKey: env.RESEND_API_KEY, from: env.RESEND_FROM_EMAIL, to: env.ALERT_EMAIL_TO, subject, text })),
  ]);
  return { kind, telegram, email };
}

function parseArgs(argv) {
  const out = {};
  for (let i = 0; i < argv.length; i += 2) out[argv[i].replace(/^--/, "")] = argv[i + 1];
  return out;
}

if (import.meta.url === pathToFileURL(process.argv[1] ?? "").href) {
  const a = parseArgs(process.argv.slice(2));
  const result = await runAlert(
    { status: a.status, previous: a.previous, target: a.target ?? "api", http: a.http, runUrl: a["run-url"] },
    process.env,
  );
  for (const channel of ["telegram", "email"]) {
    const r = result[channel];
    if (r && !r.sent) console.log(`::warning::${channel} alert not sent: ${r.reason}`);
  }
  console.log(JSON.stringify(result));
}
