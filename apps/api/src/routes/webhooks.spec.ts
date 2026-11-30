import { describe, it, expect, vi } from "vitest";
import request from "supertest";
import bcrypt from "bcrypt";
import { createHmac, randomBytes, randomUUID } from "node:crypto";

// env.ts reads RESEND_WEBHOOK_SECRET at import time — set it before server.js loads.
const SECRET_KEY = vi.hoisted(() => {
  const key = Buffer.from("neo190-test-signing-key-32-bytes!").toString("base64");
  process.env.RESEND_WEBHOOK_SECRET = `whsec_${key}`;
  return key;
});

import { app } from "../server.js";
import { withTenant, insertPatient, insertStaffUser, insertPractitioner } from "../db.js";
import { insertPatientEmailSend, insertEmailSend, recordEmailClick, findEmailSendIdForLink, deleteEmailClicksOlderThan } from "../db/emailSend.js";
import { getWebhookEvent } from "../db/webhookEvent.js";
import { verifyResendWebhook, ResendWebhookNotConfiguredError } from "../mailer.js";
import { signAuthToken } from "../utils/jwt.js";
import type { StaffRole } from "../db/users.js";

/**
 * NEO-190: Resend's webhook moves a patient email's delivery status, through
 * the real Express stack (raw body + signature) and real Postgres.
 */
const TENANT_SLUG = process.env.DEFAULT_TENANT_SLUG ?? "test";

function suffix(): string {
  return `${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;
}

/** Standard Webhooks signature, as Resend (Svix) computes it. */
function sign(body: string, key = SECRET_KEY): Record<string, string> {
  const id = `msg_${randomUUID()}`;
  const timestamp = String(Math.floor(Date.now() / 1000));
  const signature = createHmac("sha256", Buffer.from(key, "base64")).update(`${id}.${timestamp}.${body}`).digest("base64");
  return { "svix-id": id, "svix-timestamp": timestamp, "svix-signature": `v1,${signature}`, "content-type": "application/json" };
}

function event(type: string, emailId: string, extra: Record<string, unknown> = {}, tenant: string | null = TENANT_SLUG): string {
  return JSON.stringify({
    type,
    created_at: new Date().toISOString(),
    data: {
      email_id: emailId,
      created_at: new Date().toISOString(),
      from: "notifications@mail.neosleepcare.com",
      to: ["p***@example.mx"],
      subject: "x",
      message_id: `<${emailId}@resend>`,
      ...(tenant ? { tags: { tenant, kind: "questionnaire_link" } } : {}),
      ...extra,
    },
  });
}

async function post(body: string, headers = sign(body)) {
  return request(app).post("/api/v1/webhooks/resend").set(headers).send(body);
}

async function sentEmail(): Promise<{ patientId: string; messageId: string }> {
  return withTenant(TENANT_SLUG, async (client) => {
    const patient = await insertPatient(client, { first_name: "Web", last_name: `Hook-${suffix()}`, region: "MX" });
    const messageId = `re_${randomUUID()}`;
    await insertPatientEmailSend(client, { patientId: patient.id, sentBy: null, kind: "questionnaire_link", sentToMasked: "w***@example.mx", providerMessageId: messageId });
    return { patientId: patient.id, messageId };
  });
}

async function statusOf(messageId: string): Promise<{ status: string; status_detail: string | null }> {
  return withTenant(TENANT_SLUG, async (client) => {
    const { rows } = await client.query<{ status: string; status_detail: string | null }>(
      "SELECT status, status_detail FROM email_send WHERE provider_message_id = $1",
      [messageId]
    );
    return rows[0]!;
  });
}

async function staffAuth(role: StaffRole): Promise<string> {
  return withTenant(TENANT_SLUG, async (client) => {
    const email = `qa-webhook-${role}-${suffix()}@neosleepcare.com`;
    const user = await insertStaffUser(client, email, "QA", "Webhook", role, await bcrypt.hash("x", 4), false);
    return `Bearer ${signAuthToken({ id: user!.id, email, role, token_version: 0 })}`;
  });
}

describe("POST /webhooks/resend", () => {
  it("marks the email delivered when Resend says so", async () => {
    const { messageId } = await sentEmail();
    const res = await post(event("email.delivered", messageId));
    expect(res.status).toBe(200);
    expect(res.body.outcome).toBe("applied");
    expect((await statusOf(messageId)).status).toBe("delivered");
  });

  it("stores why a bounce happened", async () => {
    const { messageId } = await sentEmail();
    await post(event("email.bounced", messageId, { bounce: { type: "Permanent", subType: "General", message: "Mailbox does not exist" } }));
    expect(await statusOf(messageId)).toEqual({ status: "bounced", status_detail: "Permanent · General · Mailbox does not exist" });
  });

  it("@NEO-280 AC3 never moves back: a late 'delayed' after 'delivered' is ignored, a spam complaint still wins", async () => {
    const { messageId } = await sentEmail();
    await post(event("email.delivered", messageId));
    const late = await post(event("email.delivery_delayed", messageId));
    expect(late.body.outcome).toBe("stale");
    expect((await statusOf(messageId)).status).toBe("delivered");
    await post(event("email.complained", messageId));
    expect((await statusOf(messageId)).status).toBe("complained");
  });

  it("rejects a wrong signature and changes nothing", async () => {
    const { messageId } = await sentEmail();
    const body = event("email.delivered", messageId);
    const forged = sign(body, Buffer.from("some-other-key-not-the-real-one").toString("base64"));
    const res = await post(body, forged);
    expect(res.status).toBe(400);
    expect((await statusOf(messageId)).status).toBe("sent");
  });

  it("rejects a body changed after signing", async () => {
    const { messageId } = await sentEmail();
    const headers = sign(event("email.delivered", messageId));
    const res = await post(event("email.complained", messageId), headers);
    expect(res.status).toBe(400);
  });

  it("answers 200 but touches nothing for emails that aren't patient emails", async () => {
    const { messageId } = await sentEmail();
    expect((await post(event("email.delivered", messageId, {}, null))).body.outcome).toBe("no_tenant");
    expect((await post(event("email.delivered", messageId, {}, "no_such_tenant"))).body.outcome).toBe("no_tenant");
    expect((await post(event("email.delivered", `re_${randomUUID()}`))).body.outcome).toBe("unknown_email");
    expect((await post(event("email.received", messageId))).body.outcome).toBe("ignored_event");
    expect((await statusOf(messageId)).status).toBe("sent");
  });

  it("@NEO-280 AC3 AC4 raises the status on open and click, and a later 'delivered' never lowers it",async () => {
    const { messageId } = await sentEmail();
    expect((await post(event("email.opened", messageId))).body.outcome).toBe("applied");
    expect((await statusOf(messageId)).status).toBe("opened");
    expect((await post(event("email.delivered", messageId))).body.outcome).toBe("stale");
    expect((await statusOf(messageId)).status).toBe("opened");
    expect((await post(event("email.clicked", messageId))).body.outcome).toBe("applied");
    expect((await statusOf(messageId)).status).toBe("clicked");
    expect((await post(event("email.opened", messageId))).body.outcome).toBe("stale");
    expect((await statusOf(messageId)).status).toBe("clicked");
  });

  it("@NEO-280 AC11 stores the raw event first and applies a repeated delivery once (CORE-213)", async () => {
    const { messageId } = await sentEmail();
    const body = event("email.delivered", messageId);
    const headers = sign(body);
    const first = await post(body, headers);
    expect(first.body.outcome).toBe("applied");

    // Resend retries with the same svix-id; a later complaint must not be undone by it.
    await post(event("email.complained", messageId));
    const retry = await post(body, headers);
    expect(retry.status).toBe(200);
    expect(retry.body.outcome).toBe("duplicate");
    expect((await statusOf(messageId)).status).toBe("complained");

    const stored = await withTenant(TENANT_SLUG, (client) => getWebhookEvent(client, "resend", headers["svix-id"]!));
    expect(stored).toMatchObject({ source: "resend", event_type: "email.delivered", status: "processed", attempts: 1, metadata: { outcome: "applied" } });
    expect(stored!.payload).toMatchObject({ type: "email.delivered", data: { email_id: messageId } });
  });

  it("keeps an event that matches nothing, marked skipped", async () => {
    const body = event("email.delivered", `re_${randomUUID()}`, {}, null);
    const headers = sign(body);
    expect((await post(body, headers)).body.outcome).toBe("no_tenant");
    const stored = await withTenant(TENANT_SLUG, (client) => getWebhookEvent(client, "resend", headers["svix-id"]!));
    expect(stored).toMatchObject({ status: "skipped", metadata: { outcome: "no_tenant" } });
    expect((await post(body, headers)).body.outcome).toBe("duplicate");
  });

  it("refuses to verify anything without a configured secret", () => {
    expect(() => verifyResendWebhook("{}", { id: "a", timestamp: "1", signature: "v1,x" }, null)).toThrow(ResendWebhookNotConfiguredError);
    expect(() => verifyResendWebhook("{}", { id: "a", timestamp: "1", signature: "v1,x" }, `whsec_${randomBytes(24).toString("base64")}`)).toThrow();
  });
});

describe("GET /patient/:id/email-sends", () => {
  it("@NEO-280 AC1 AC8 lists what was sent and its status, masked, newest first", async () => {
    const { patientId, messageId } = await sentEmail();
    await post(event("email.delivered", messageId));
    const res = await request(app).get(`/api/v1/patient/${patientId}/email-sends`).set("Authorization", await staffAuth("admin"));
    expect(res.status).toBe(200);
    expect(res.body.sends).toHaveLength(1);
    expect(res.body.sends[0]).toMatchObject({ kind: "questionnaire_link", sent_to_masked: "w***@example.mx", status: "delivered" });
    expect(res.body.sends[0]).not.toHaveProperty("provider_message_id");
  });

  it("is closed to roles that can't see studies", async () => {
    const { patientId } = await sentEmail();
    const res = await request(app).get(`/api/v1/patient/${patientId}/email-sends`).set("Authorization", await staffAuth("rep"));
    expect(res.status).toBe(403);
  });
});

describe("GET /practitioner/:id/email-sends (NEO-280)", () => {
  async function sentToDoctor(): Promise<{ practitionerId: string; messageId: string }> {
    return withTenant(TENANT_SLUG, async (client) => {
      const doc = await insertPractitioner(client, { first_name: "Doc", last_name: `Mail-${suffix()}`, email: `qa-doc-${suffix()}@example.mx` });
      const messageId = `re_${randomUUID()}`;
      await insertEmailSend(client, { recipientKind: "practitioner", recipientId: doc.id, sentBy: null, kind: "partner_invite", sentToMasked: "d***@example.mx", providerMessageId: messageId });
      return { practitionerId: doc.id, messageId };
    });
  }

  it("@NEO-280 AC2 AC8 lists a doctor's emails with status from the webhook, masked, without the provider id",async () => {
    const { practitionerId, messageId } = await sentToDoctor();
    await post(event("email.delivered", messageId));
    const res = await request(app).get(`/api/v1/practitioner/${practitionerId}/email-sends`).set("Authorization", await staffAuth("admin"));
    expect(res.status).toBe(200);
    expect(res.body.sends).toHaveLength(1);
    expect(res.body.sends[0]).toMatchObject({ kind: "partner_invite", sent_to_masked: "d***@example.mx", status: "delivered", click_count: 0, last_click: null });
    expect(res.body.sends[0]).not.toHaveProperty("provider_message_id");
  });

  it("requires a login", async () => {
    const { practitionerId } = await sentToDoctor();
    expect((await request(app).get(`/api/v1/practitioner/${practitionerId}/email-sends`)).status).toBe(401);
  });
});

describe("email clicks (NEO-280)", () => {
  it("@NEO-280 AC5 AC7 records the parsed device, raises the status to clicked, keeps every click and exposes the last one", async () => {
    const { patientId, messageId } = await sentEmail();
    await post(event("email.delivered", messageId));
    await withTenant(TENANT_SLUG, async (client) => {
      const { rows } = await client.query<{ id: string }>("SELECT id FROM email_send WHERE provider_message_id = $1", [messageId]);
      await recordEmailClick(client, rows[0]!.id, { device_type: "desktop", browser: "Chrome", browser_version: "130", os: "macOS", os_version: "14" }, new Date(Date.now() - 60_000));
      await recordEmailClick(client, rows[0]!.id, { device_type: "mobile", browser: "Safari", browser_version: "18", os: "iOS", os_version: "18" });
    });
    expect((await statusOf(messageId)).status).toBe("clicked");
    const res = await request(app).get(`/api/v1/patient/${patientId}/email-sends`).set("Authorization", await staffAuth("admin"));
    expect(res.body.sends[0].click_count).toBe(2);
    expect(res.body.sends[0].last_click).toMatchObject({ device_type: "mobile", browser: "Safari", os: "iOS", os_version: "18" });
    expect(Object.keys(res.body.sends[0].last_click).sort()).toEqual(["browser", "browser_version", "clicked_at", "device_type", "os", "os_version"]);
  });

  it("@NEO-280 AC6 stores no IP or raw user agent column",async () => {
    const cols = await withTenant(TENANT_SLUG, async (client) => {
      const { rows } = await client.query<{ column_name: string }>(
        "SELECT column_name FROM information_schema.columns WHERE table_schema = current_schema() AND table_name = 'email_click'"
      );
      return rows.map((r) => r.column_name);
    });
    expect(cols.some((c) => /ip|user_agent|ua$/i.test(c))).toBe(false);
  });

  it("finds the newest send for a questionnaire request", async () => {
    const found = await withTenant(TENANT_SLUG, async (client) => findEmailSendIdForLink(client, { questionnaireRequestId: randomUUID() }));
    expect(found).toBeNull();
  });

  it("@NEO-280 AC12 retention deletes only clicks older than the cutoff", async () => {
    const { messageId } = await sentEmail();
    const deleted = await withTenant(TENANT_SLUG, async (client) => {
      const { rows } = await client.query<{ id: string }>("SELECT id FROM email_send WHERE provider_message_id = $1", [messageId]);
      const device = { device_type: "desktop" as const, browser: "Chrome", browser_version: "130", os: "macOS", os_version: "14" };
      await recordEmailClick(client, rows[0]!.id, device, new Date("2020-01-01"));
      await recordEmailClick(client, rows[0]!.id, device, new Date());
      await deleteEmailClicksOlderThan(client, new Date("2021-01-01"));
      const left = await client.query("SELECT 1 FROM email_click WHERE email_send_id = $1", [rows[0]!.id]);
      return left.rowCount;
    });
    expect(deleted).toBe(1);
  });
});

const BOUNCE = { bounce: { type: "Permanent", subType: "General", message: "Mailbox does not exist" } };

describe("NEO-279: bounce alert", () => {
  /** A patient with a primary doctor and one email sent by a real staff user (or nobody). */
  async function bouncing(withSender: boolean) {
    return withTenant(TENANT_SLUG, async (client) => {
      const doctor = await insertPractitioner(client, { first_name: "Bounce", last_name: `Doc-${suffix()}`, email: `bounce-doc-${suffix()}@example.mx` });
      const patient = await insertPatient(client, { first_name: "Bounce", last_name: `Pat-${suffix()}`, region: "MX", practitioner_id: doctor.id });
      let senderUserId: string | null = null;
      let senderIdentityId: string | null = null;
      if (withSender) {
        const user = await insertStaffUser(client, `bounce-sender-${suffix()}@neosleepcare.com`, "Send", "Er", "rep", await bcrypt.hash("x", 4), false);
        senderUserId = user!.id;
        senderIdentityId = (await client.query<{ identity_id: string }>("SELECT identity_id FROM users WHERE id = $1", [senderUserId])).rows[0]!.identity_id;
      }
      const messageId = `re_${randomUUID()}`;
      await insertPatientEmailSend(client, { patientId: patient.id, sentBy: senderUserId, kind: "questionnaire_link", sentToMasked: "b***@example.mx", providerMessageId: messageId });
      return { patientId: patient.id, messageId, doctorIdentityId: doctor.identity_id, senderIdentityId };
    });
  }

  async function alerts(identityId: string, patientId: string) {
    const { rows } = await withTenant(TENANT_SLUG, (client) =>
      client.query<{ type: string; action_url: string | null; title: string | null; body: string | null }>(
        "SELECT type, action_url, title, body FROM notification WHERE identity_id = $1 AND type = 'patient_email_bounced' AND action_url = $2",
        [identityId, `/patients/${patientId}`]
      )
    );
    return rows;
  }

  it("alerts the sender when the email bounces, linking to the patient", async () => {
    const { patientId, messageId, senderIdentityId, doctorIdentityId } = await bouncing(true);
    expect((await post(event("email.bounced", messageId, BOUNCE))).body.outcome).toBe("applied");
    expect(await alerts(senderIdentityId!, patientId)).toHaveLength(1);
    expect(await alerts(doctorIdentityId, patientId)).toEqual([]);
  });

  it("alerts the patient's primary doctor when nobody sent it", async () => {
    const { patientId, messageId, doctorIdentityId } = await bouncing(false);
    await post(event("email.bounced", messageId, BOUNCE));
    expect(await alerts(doctorIdentityId, patientId)).toHaveLength(1);
  });

  it("never alerts on a delay, a delivery or a complaint", async () => {
    const { patientId, messageId, senderIdentityId } = await bouncing(true);
    await post(event("email.delivery_delayed", messageId));
    await post(event("email.delivered", messageId));
    await post(event("email.complained", messageId));
    expect(await alerts(senderIdentityId!, patientId)).toEqual([]);
  });

  it("sends one alert when Resend repeats the bounce", async () => {
    const { patientId, messageId, senderIdentityId } = await bouncing(true);
    const body = event("email.bounced", messageId, BOUNCE);
    const headers = sign(body);
    await post(body, headers);
    await post(body, headers);
    await post(event("email.bounced", messageId, BOUNCE));
    expect(await alerts(senderIdentityId!, patientId)).toHaveLength(1);
  });

  it("keeps the alert copy free of patient data", async () => {
    const { patientId, messageId, senderIdentityId } = await bouncing(true);
    await post(event("email.bounced", messageId, BOUNCE));
    const [row] = await alerts(senderIdentityId!, patientId);
    expect(`${row!.title} ${row!.body}`).not.toMatch(/@|Pat-|Bounce/);
  });
});
