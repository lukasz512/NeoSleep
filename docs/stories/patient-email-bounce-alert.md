## Refined User Story: Bounce alert for patient emails

**Classification**: feature — small, builds on the NEO-190 delivery log; adds one notification type.
**Raw input**: "close NEO-190; the bounce alert is a separate ticket. Recipients: the sender, else the patient's primary doctor." (Łukasz, 2026-11-28, NEO-279)

### As a clinic user who sent a patient an email, I want to be told when it bounced so that I can fix the address and resend instead of assuming the patient got it.

### Decisions (locked with Łukasz, 2026-11-28)
1. Separate ticket after closing NEO-190.
2. Recipient: the sender (if still an active user); otherwise the patient's primary doctor (`patient.practitioner_id` → `practitioner.identity_id`). If neither exists, nobody is alerted and nothing fails.

### Stakeholder Notes
- 👤 User: sees an in-app and push notification that links to the patient.
- 🏢 Client: no tenant configuration; user notification preferences apply as for any `operational` event.
- 🩺 Patient: no change. A bounce means the patient never got the email, so the alert closes that gap.
- 🚀 Platform: one catalog entry, reuses `notify()`. Fires inside the webhook savepoint, so a failure rolls back and Resend retries.
- ⚖️ Compliance: copy is PHI-free (no name, address or reason). Only the patient link carries an id.

### Medical-Industry Trend Check
- n/a.

### Acceptance Criteria
- [ ] A `bounced` event that moves the status alerts the sender once.
- [ ] With no active sender, the patient's primary doctor is alerted instead.
- [ ] `delayed`, `delivered` and `complained` never alert.
- [ ] A repeated or stale bounce delivery produces exactly one alert.
- [ ] The title and body contain no patient data, and exist in en, pl and mx.
- [ ] The alert links to the patient.
