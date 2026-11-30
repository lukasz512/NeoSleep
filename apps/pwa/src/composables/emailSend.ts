/** Shared shapes for the email delivery log (NEO-190, NEO-280). */

export type EmailSendStatus = "sent" | "delayed" | "delivered" | "opened" | "clicked" | "bounced" | "failed" | "suppressed" | "complained";

export type EmailKind =
  | "questionnaire_link"
  | "signed_copy"
  | "appointment"
  | "document_link"
  | "partner_invite"
  | "partner_join_thank_you"
  | "account_created";

export interface EmailClickView {
  clicked_at: string;
  device_type: "mobile" | "tablet" | "desktop" | "unknown";
  browser: string | null;
  browser_version: string | null;
  os: string | null;
  os_version: string | null;
}

/** One email the app sent and what Resend reported about it. */
export interface EmailSend {
  id: string;
  kind: EmailKind;
  sent_to_masked: string;
  status: EmailSendStatus;
  status_detail: string | null;
  status_at: string | null;
  created_at: string;
  questionnaire_request_id: string | null;
  click_count: number;
  last_click: EmailClickView | null;
}

export function emailStatusTone(status: EmailSendStatus): "ok" | "warn" | "bad" | "neutral" {
  if (status === "delivered" || status === "opened" || status === "clicked") return "ok";
  if (status === "delayed") return "warn";
  if (status === "sent") return "neutral";
  return "bad";
}

/** "Safari 18 · iOS 18" — parsed values only, empty when nothing was recognised. */
export function emailClickDevice(click: EmailClickView): string {
  const part = (name: string | null, version: string | null) => (name ? (version ? `${name} ${version}` : name) : "");
  return [part(click.browser, click.browser_version), part(click.os, click.os_version)].filter(Boolean).join(" · ");
}
