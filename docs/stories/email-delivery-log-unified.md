## Refined User Story: Unified email delivery log with click and device signals (NEO-280)

**Classification**: feature
**Raw input**: Patient email shows "Entregado" but never "read". Show statuses of all sent emails, to doctors too. Best-effort open status (fall back to last reliable status). Clicked link is the signal that matters most, with phone/browser/OS so we can trace the flow and find problems. Update privacy text everywhere (website, agreements, etc.).

### As a clinic staff member (rep/admin), I want to see every email we sent to a patient or doctor with its latest reliable status, and when a link was clicked, from which device, so that I can follow the flow and find where it breaks.

### Stakeholder Notes
- 👤 User: Staff see one status per email in the patient and doctor profile. Today they cannot tell "never opened" from "opened and ignored", and doctor emails show nothing.
- 🏢 Client: Clinics can prove a document reached the patient and chase the ones that did not. Device data shows which step of the flow fails (for example, signing on small phones).
- 🩺 Patient: Indirect only: a consent or document link that never gets opened is caught sooner. No clinical effect.
- 🚀 NeoCRM/Platform: Generic per tenant, one log table for all recipient kinds. Reusable by every white-label client.
- ⚖️ Compliance: Real flag. Open pixels and click/device capture are personal-data processing (RODO PL, LFPDPPP MX). Needs privacy-text updates and a lawyer's sign-off on the wording. No new third party: clicks are captured first-party on our own endpoints.

### Medical-Industry Trend Check
n/a for a web search. Known constraint (from earlier analysis, not re-sourced): Apple Mail Privacy Protection preloads images, so "opened" is unreliable. Hence the fallback rule below.

### Design notes (grounded in the code)
- Today only `patient_email_send` exists (patient_id NOT NULL). Webhook (`commands/emailDelivery.ts`) ignores emails without a row and ignores open/click events.
- Link clicks are already seen first-party: `document_link` and `questionnaire_request` store `opened_at` / `open_count` through `/public/document` and `/public/questionnaire/opened`. Device capture goes there (User-Agent header), not into Resend click tracking. No tracked-redirect domain and no extra third party.
- Resend open tracking is the only "opened" source and stays best-effort.

### Acceptance Criteria (each is a test)
- [ ] One tenant-schema table `email_send` replaces `patient_email_send`: recipient kind (patient / practitioner / user) plus recipient id, kind, masked address, provider message id, status, status_at. Existing rows migrated, nothing dropped. Integration test on real DB.
- [ ] Doctor invite and doctor-facing emails write a row and receive webhook status. Password-reset email is out of scope (no tracking on security mail). Test.
- [ ] Statuses: sent, delayed, delivered, opened, clicked, plus the existing failure ones. Rank never moves backward; `clicked` outranks `opened` outranks `delivered`; `complained`/bounces keep current rules. Unit test on rank.
- [ ] Display rule: show the highest status that reached us. If no open event ever arrives, the UI shows "Delivered" with no "not read" claim. Test: delivered-only row never renders an unread label.
- [ ] A click on a document or questionnaire link records an event: time, parsed device type, browser, OS. Test with iPhone Safari, Android Chrome, desktop UAs.
- [ ] Default decision: raw IP and full User-Agent string are not stored; only parsed device type, browser name/major version, OS name/major version. Test asserts no IP column and no raw UA.
- [ ] Click events are append-only per email (several clicks keep history); the email's status becomes `clicked`.
- [ ] Patient profile and doctor profile show the email list with status badge and, for clicks, "Opened on iPhone · Safari · iOS 18, 29/11/26 4:54 p.m." Strings in en/pl/mx; parity check passes.
- [ ] Open tracking is enabled for doctor emails and for patient emails, labelled "probably read" for patients (per Łukasz's decision).
- [ ] Privacy text updated in EN/PL/MX: website Privacy page and Help FAQ (apps/web), the platform privacy notice, the consent/aviso text patients accept, the partner agreement, and the clinic `privacy_notice_url` fallback. Each states: delivery status, open and click signals, device/browser/OS, purpose (service quality), what is not stored (IP), retention period. Test: every listed surface contains the new keys in all three languages.
- [ ] Webhook stays idempotent (CORE-213) and tenant-tag based; events for unknown emails are still skipped.
- [ ] Retention default: click events deleted after 12 months by a scheduled job. Test with seeded old rows.

### Open Questions
- [ ] Legal wording of the PL (RODO) and MX (LFPDPPP) privacy texts and the retention period: who signs off (Dra. Lorena's lawyer, or counsel)? Draft goes to Łukasz for review before it ships.

### Hand-off
→ `/arch assess unified email_send table` (schema, migration of `patient_email_send`, tenant schema regeneration)
→ `/perspective legal` for the privacy wording
→ `/dev feat email-delivery-log-unified` after the above
