## Refined User Story: Send the patient-app invite from the patient card

### As a clinic employee, I want to send a patient the link to their app from the patient's card, so that the patient can open their own space.

### Acceptance Criteria
- AC1: On the Details tab the clinic sees the invite status (not sent, sent to a masked address, used, expired) and a Send button.
- AC2: Send emails the one-time link; the card then says it was sent to the masked address, also after a reload.
- AC3: A patient without an email gets a clear message instead of a send.
- AC4: The patient opens the link and lands in the patient app on /p (proved by the NEO-335 e2e, which signs in through the invite).
