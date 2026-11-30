import type { PoolClient } from "pg";

/**
 * NEO-190 / NEO-280: what happened to each email the app sent to a patient,
 * a doctor (practitioner) or a user. The row is written when Resend accepts the
 * email; Resend's webhook then moves `status` forward (commands/emailDelivery.ts)
 * and a click on the link in the email (first-party, routes/public.ts) records an
 * `email_click` row and moves it to "clicked". No health data, no full address,
 * no link, no IP and no raw User-Agent.
 */
export type EmailRecipientKind = "patient" | "practitioner" | "user";
export type EmailKind =
  | "questionnaire_link"
  | "signed_copy"
  | "appointment"
  | "document_link"
  | "partner_invite"
  | "partner_join_thank_you"
  | "account_created";
export type EmailStatus = "sent" | "delayed" | "delivered" | "opened" | "clicked" | "bounced" | "failed" | "suppressed" | "complained";
export type ClickDeviceType = "mobile" | "tablet" | "desktop" | "unknown";

export interface EmailSend {
  id: string;
  recipient_kind: EmailRecipientKind;
  recipient_id: string;
  sent_by: string | null;
  kind: EmailKind;
  questionnaire_request_id: string | null;
  appointment_id: string | null;
  document_link_id: string | null;
  sent_to_masked: string;
  provider_message_id: string | null;
  status: EmailStatus;
  status_detail: string | null;
  status_at: Date | null;
  created_at: Date;
}

export interface EmailClickDevice {
  device_type: ClickDeviceType;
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

/** An email with its latest click (null when the link was never clicked). */
export interface EmailSendWithClick extends EmailSend {
  last_click: EmailClick | null;
  click_count: number;
}

/**
 * Webhooks can arrive late or out of order (a "delayed" after "delivered").
 * A status only replaces one of a lower rank, so the row never moves back.
 * "opened" is best effort (image preloading makes it unreliable), so a row
 * that never gets it simply stays "delivered" — the UI never claims "unread".
 * A click outranks an open; a failure can only follow a send, and a spam
 * complaint outranks everything: it can follow a delivery.
 */
export const EMAIL_STATUS_RANK: Record<EmailStatus, number> = {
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
    recipientKind: EmailRecipientKind;
    recipientId: string;
    sentBy: string | null;
    kind: EmailKind;
    questionnaireRequestId?: string | null;
    appointmentId?: string | null;
    documentLinkId?: string | null;
    sentToMasked: string;
    providerMessageId: string | null;
  }
): Promise<EmailSend> {
  const { rows } = await client.query<EmailSend>(
    `INSERT INTO email_send (recipient_kind, recipient_id, sent_by, kind, questionnaire_request_id, appointment_id, document_link_id, sent_to_masked, provider_message_id)
     VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9)
     RETURNING *`,
    [
      input.recipientKind,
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

/** Patient emails are the common case: same as insertEmailSend with recipient_kind "patient". */
export function insertPatientEmailSend(
  client: PoolClient,
  input: {
    patientId: string;
    sentBy: string | null;
    kind: EmailKind;
    questionnaireRequestId?: string | null;
    appointmentId?: string | null;
    documentLinkId?: string | null;
    sentToMasked: string;
    providerMessageId: string | null;
  }
): Promise<EmailSend> {
  const { patientId, ...rest } = input;
  return insertEmailSend(client, { ...rest, recipientKind: "patient", recipientId: patientId });
}

/** The email a Resend message id belongs to (null when it isn't ours), for the webhook and the bounce alert. */
export async function getEmailSendByMessageId(
  client: PoolClient,
  providerMessageId: string
): Promise<Pick<EmailSend, "id" | "recipient_kind" | "recipient_id" | "sent_by"> | null> {
  const { rows } = await client.query<Pick<EmailSend, "id" | "recipient_kind" | "recipient_id" | "sent_by">>(
    "SELECT id, recipient_kind, recipient_id, sent_by FROM email_send WHERE provider_message_id = $1",
    [providerMessageId]
  );
  return rows[0] ?? null;
}

function lowerRanks(status: EmailStatus): string[] {
  return Object.entries(EMAIL_STATUS_RANK)
    .filter(([, rank]) => rank < EMAIL_STATUS_RANK[status])
    .map(([s]) => s);
}

/** Applies a delivery event; returns false when no row has this message id or the status would move back. */
export async function applyEmailStatus(
  client: PoolClient,
  providerMessageId: string,
  status: EmailStatus,
  detail: string | null,
  at: Date
): Promise<boolean> {
  // Same-rank terminal statuses (bounced/failed/suppressed) don't overwrite each other either.
  const { rowCount } = await client.query(
    `UPDATE email_send
        SET status = $2, status_detail = $3, status_at = $4
      WHERE provider_message_id = $1 AND status = ANY($5::text[])`,
    [providerMessageId, status, detail, at, lowerRanks(status)]
  );
  return (rowCount ?? 0) > 0;
}

/**
 * The email a clicked link belongs to: the newest row for that document link, or
 * for that questionnaire request (a resend creates a new row for the same request).
 */
export async function findEmailSendIdForLink(
  client: PoolClient,
  link: { documentLinkId: string } | { questionnaireRequestId: string }
): Promise<string | null> {
  const [column, id] = "documentLinkId" in link ? ["document_link_id", link.documentLinkId] : ["questionnaire_request_id", link.questionnaireRequestId];
  const { rows } = await client.query<{ id: string }>(`SELECT id FROM email_send WHERE ${column} = $1 ORDER BY created_at DESC LIMIT 1`, [id]);
  return rows[0]?.id ?? null;
}

/** Click device rows are kept 12 months (NEO-280), then purged. */
export const EMAIL_CLICK_RETENTION_DAYS = 365;

/**
 * Appends one click (history is never rewritten) and moves the email to "clicked".
 * Only the parsed device is stored: no IP and no raw User-Agent (NEO-280).
 */
export async function recordEmailClick(client: PoolClient, emailSendId: string, device: EmailClickDevice, at = new Date()): Promise<EmailClick> {
  const { rows } = await client.query<EmailClick>(
    `INSERT INTO email_click (email_send_id, clicked_at, device_type, browser, browser_version, os, os_version)
     VALUES ($1, $2, $3, $4, $5, $6, $7)
     RETURNING *`,
    [emailSendId, at, device.device_type, device.browser, device.browser_version, device.os, device.os_version]
  );
  await client.query(`UPDATE email_send SET status = 'clicked', status_detail = NULL, status_at = $2 WHERE id = $1 AND status = ANY($3::text[])`, [
    emailSendId,
    at,
    lowerRanks("clicked"),
  ]);
  // No scheduler exists, so the retention purge piggybacks on the write path.
  await deleteEmailClicksOlderThan(client, new Date(at.getTime() - EMAIL_CLICK_RETENTION_DAYS * 24 * 60 * 60 * 1000));
  return rows[0]!;
}

/** Deletes click events older than the retention window; returns how many. */
export async function deleteEmailClicksOlderThan(client: PoolClient, cutoff: Date): Promise<number> {
  const { rowCount } = await client.query("DELETE FROM email_click WHERE clicked_at < $1", [cutoff]);
  return rowCount ?? 0;
}

export async function listEmailSends(
  client: PoolClient,
  recipientKind: EmailRecipientKind,
  recipientId: string,
  limit = 50
): Promise<EmailSendWithClick[]> {
  const { rows } = await client.query<EmailSend & { click: EmailClick | null; click_count: string }>(
    `SELECT s.*, to_jsonb(c) AS click, COALESCE(n.count, 0) AS click_count
       FROM email_send s
       LEFT JOIN LATERAL (
         SELECT * FROM email_click WHERE email_send_id = s.id ORDER BY clicked_at DESC LIMIT 1
       ) c ON true
       LEFT JOIN LATERAL (
         SELECT count(*) AS count FROM email_click WHERE email_send_id = s.id
       ) n ON true
      WHERE s.recipient_kind = $1 AND s.recipient_id = $2
      ORDER BY s.created_at DESC
      LIMIT $3`,
    [recipientKind, recipientId, limit]
  );
  return rows.map(({ click, click_count, ...send }) => ({ ...send, last_click: click, click_count: Number(click_count) }));
}
