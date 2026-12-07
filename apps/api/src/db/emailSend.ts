import type { PoolClient } from "pg";

/**
 * NEO-273: what happened to each email the app sent, for every recipient type.
 * The row is written when Resend accepts the email; Resend's webhook then moves
 * `status` forward (commands/emailDelivery.ts). No health data, no full
 * address, no link.
 */
export type EmailRecipientType = "patient" | "practitioner" | "user";
export type EmailSendKind =
  | "questionnaire_link"
  | "signed_copy"
  | "appointment"
  | "document_link"
  | "partner_invite"
  | "partner_thank_you"
  | "account_created"
  | "password_reset"
  | "patient_invite";
export type EmailSendStatus =
  | "sent"
  | "delayed"
  | "delivered"
  | "opened"
  | "clicked"
  | "bounced"
  | "failed"
  | "suppressed"
  | "complained";

/**
 * NEO-280: what we keep of a click on an emailed link. Parsed facts only; the
 * raw User-Agent and the IP address are never stored.
 */
export interface EmailClickDevice {
  device_type: "mobile" | "tablet" | "desktop" | "unknown";
  browser: string | null;
  browser_version: string | null;
  os: string | null;
  os_version: string | null;
}

export interface EmailClick extends EmailClickDevice {
  id: string;
  email_send_id: string;
  clicked_at: Date;
}

export interface EmailSend {
  id: string;
  recipient_type: EmailRecipientType;
  recipient_id: string;
  sent_by: string | null;
  kind: EmailSendKind;
  questionnaire_request_id: string | null;
  appointment_id: string | null;
  document_link_id: string | null;
  sent_to_masked: string;
  provider_message_id: string | null;
  status: EmailSendStatus;
  status_detail: string | null;
  status_at: Date | null;
  created_at: Date;
}

/**
 * Webhooks can arrive late or out of order (a "delayed" after "delivered").
 * A status only replaces one of a lower rank, so the row never moves back.
 * A spam complaint outranks everything: it can follow a delivery. Opens and
 * clicks (NEO-280) rank above delivered but below terminal failures, so a late
 * open signal never hides a bounce.
 */
export const EMAIL_STATUS_RANK: Record<EmailSendStatus, number> = {
  sent: 0,
  delayed: 1,
  delivered: 2,
  opened: 3,
  clicked: 4,
  bounced: 5,
  failed: 5,
  suppressed: 5,
  complained: 6,
};

export async function insertEmailSend(
  client: PoolClient,
  input: {
    recipientType: EmailRecipientType;
    recipientId: string;
    sentBy: string | null;
    kind: EmailSendKind;
    questionnaireRequestId?: string | null;
    appointmentId?: string | null;
    documentLinkId?: string | null;
    sentToMasked: string;
    providerMessageId: string | null;
  }
): Promise<EmailSend> {
  const { rows } = await client.query<EmailSend>(
    `INSERT INTO email_send (recipient_type, recipient_id, sent_by, kind, questionnaire_request_id, appointment_id, document_link_id, sent_to_masked, provider_message_id)
     VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9)
     RETURNING *`,
    [
      input.recipientType,
      input.recipientId,
      input.sentBy,
      input.kind,
      input.questionnaireRequestId ?? null,
      input.appointmentId ?? null,
      input.documentLinkId ?? null,
      input.sentToMasked,
      input.providerMessageId,
    ]
  );
  return rows[0]!;
}

/** The row a delivery event belongs to: who sent it and for which recipient. */
export async function getEmailSendByMessageId(
  client: PoolClient,
  providerMessageId: string
): Promise<{ id: string; recipient_type: EmailRecipientType; recipient_id: string; sent_by: string | null } | null> {
  const { rows } = await client.query<{ id: string; recipient_type: EmailRecipientType; recipient_id: string; sent_by: string | null }>(
    "SELECT id, recipient_type, recipient_id, sent_by FROM email_send WHERE provider_message_id = $1",
    [providerMessageId]
  );
  return rows[0] ?? null;
}

/** Applies a delivery event; returns false when no row has this message id or the status would move back. */
export async function applyEmailStatus(
  client: PoolClient,
  providerMessageId: string,
  status: EmailSendStatus,
  detail: string | null,
  at: Date
): Promise<boolean> {
  const lower = Object.entries(EMAIL_STATUS_RANK)
    .filter(([, rank]) => rank < EMAIL_STATUS_RANK[status])
    .map(([s]) => s);
  // Same-rank terminal statuses (bounced/failed/suppressed) don't overwrite each other either.
  const { rowCount } = await client.query(
    `UPDATE email_send
        SET status = $2, status_detail = $3, status_at = $4
      WHERE provider_message_id = $1 AND status = ANY($5::text[])`,
    [providerMessageId, status, detail, at, lower]
  );
  return (rowCount ?? 0) > 0;
}

export async function listEmailSends(
  client: PoolClient,
  recipientType: EmailRecipientType,
  recipientId: string,
  opts: { kinds?: EmailSendKind[]; limit?: number } = {}
): Promise<EmailSend[]> {
  const { rows } = await client.query<EmailSend>(
    `SELECT * FROM email_send
      WHERE recipient_type = $1 AND recipient_id = $2 AND ($3::text[] IS NULL OR kind = ANY($3::text[]))
      ORDER BY created_at DESC LIMIT $4`,
    [recipientType, recipientId, opts.kinds ?? null, opts.limit ?? 50]
  );
  return rows;
}

/**
 * Invite throttle input: when the latest send of this kind went to this
 * recipient, and how many went out in the last 24 h.
 */
export async function recentSendStats(
  client: PoolClient,
  recipientType: EmailRecipientType,
  recipientId: string,
  kind: EmailSendKind
): Promise<{ lastAt: Date | null; countLastDay: number }> {
  const { rows } = await client.query<{ last_at: Date | null; n: string }>(
    `SELECT max(created_at) AS last_at, count(*) FILTER (WHERE created_at > now() - interval '24 hours') AS n
       FROM email_send WHERE recipient_type = $1 AND recipient_id = $2 AND kind = $3`,
    [recipientType, recipientId, kind]
  );
  return { lastAt: rows[0]?.last_at ?? null, countLastDay: Number(rows[0]?.n ?? 0) };
}

/** The newest email that carried this link, so a click is attributed to the right send. */
export async function findEmailSendIdForLink(
  client: PoolClient,
  link: { documentLinkId: string } | { questionnaireRequestId: string }
): Promise<string | null> {
  const [column, value] =
    "documentLinkId" in link ? ["document_link_id", link.documentLinkId] : ["questionnaire_request_id", link.questionnaireRequestId];
  const { rows } = await client.query<{ id: string }>(
    `SELECT id FROM email_send WHERE ${column} = $1 ORDER BY created_at DESC LIMIT 1`,
    [value]
  );
  return rows[0]?.id ?? null;
}

/**
 * A click on an emailed link: stores the parsed device and moves the status to
 * `clicked` unless the row already holds a higher-ranked one (a bounce stays a bounce).
 */
export async function recordEmailClick(
  client: PoolClient,
  emailSendId: string,
  device: EmailClickDevice,
  at: Date = new Date()
): Promise<void> {
  await client.query(
    `INSERT INTO email_click (email_send_id, clicked_at, device_type, browser, browser_version, os, os_version)
     VALUES ($1, $2, $3, $4, $5, $6, $7)`,
    [emailSendId, at, device.device_type, device.browser, device.browser_version, device.os, device.os_version]
  );
  const lower = Object.entries(EMAIL_STATUS_RANK)
    .filter(([, rank]) => rank < EMAIL_STATUS_RANK.clicked)
    .map(([s]) => s);
  await client.query(
    `UPDATE email_send SET status = 'clicked', status_at = $2 WHERE id = $1 AND status = ANY($3::text[])`,
    [emailSendId, at, lower]
  );
}

/** Latest click per email, for the profile lists. */
export async function latestClicksFor(client: PoolClient, emailSendIds: string[]): Promise<Map<string, EmailClick>> {
  if (emailSendIds.length === 0) return new Map();
  const { rows } = await client.query<EmailClick>(
    `SELECT DISTINCT ON (email_send_id) * FROM email_click
      WHERE email_send_id = ANY($1::uuid[]) ORDER BY email_send_id, clicked_at DESC`,
    [emailSendIds]
  );
  return new Map(rows.map((r) => [r.email_send_id, r]));
}

/** Retention (NEO-280): device facts are deleted after this many days. */
export async function purgeEmailClicks(client: PoolClient, olderThanDays: number): Promise<number> {
  const { rowCount } = await client.query(`DELETE FROM email_click WHERE clicked_at < now() - make_interval(days => $1)`, [
    olderThanDays,
  ]);
  return rowCount ?? 0;
}

/**
 * Best-effort click telemetry: a failure here must never cost the patient the
 * document or the audit row, so it runs inside a savepoint and is swallowed.
 */
export async function recordEmailClickBestEffort(
  client: PoolClient,
  link: { documentLinkId: string } | { questionnaireRequestId: string },
  device: EmailClickDevice
): Promise<void> {
  await client.query("SAVEPOINT email_click_telemetry");
  try {
    const sendId = await findEmailSendIdForLink(client, link);
    if (sendId) await recordEmailClick(client, sendId, device);
    await client.query("RELEASE SAVEPOINT email_click_telemetry");
  } catch {
    await client.query("ROLLBACK TO SAVEPOINT email_click_telemetry");
  }
}

/** The click fields every profile list returns; one mapper so the views never diverge. */
export function emailClickView(c: EmailClick | undefined) {
  return c
    ? {
        clicked_at: c.clicked_at,
        device_type: c.device_type,
        browser: c.browser,
        browser_version: c.browser_version,
        os: c.os,
        os_version: c.os_version,
      }
    : null;
}
