## Refined User Story: Doctor invite email delivery log (NEO-273)

**Classification**: feature. It adds a send log and a throttle to the doctor invite.
**Raw input** (Łukasz): "I resend the invite and cannot tell whether the doctor got it. Show what was sent, to whom, and what happened to it."

### As an admin or manager, I want to see every invite mail sent to a doctor and its delivery status, and resend it safely, so I know whether the doctor received it without spamming them.

### Context
- One polymorphic `email_send` table logs each mail; Resend webhooks move its status forward only.
- The address is masked in the log; no health data and no links are stored.
- A resend is limited to one per 5 minutes and 5 per day.

### Acceptance Criteria
- [ ] Opening "Resend invite" on a doctor shows the send log: kind, masked address, time, sender and a status chip.
- [ ] "Send" posts the chosen mail language, the invite goes out and the log shows the new row.
- [ ] A resend inside the cooldown is refused (429 with retryAfter) and the button counts down instead of failing.
- [ ] Delivery events from Resend move the status forward only, and a bounce keeps its reason.
- [ ] Only admin and manager can read the log, and it never shows another doctor's sends.
