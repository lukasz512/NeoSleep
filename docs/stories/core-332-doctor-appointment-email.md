## Refined User Story: Doctor email on appointment booked / moved / cancelled

**Classification**: feature (new outbound email to a new recipient type)
**Raw input**: "mail dla maili do dr." — the doctor half of CORE-25. The patient email exists (`sendAppointmentPatientEmail`, layout A); the doctor only gets in-app and push today.

### As a doctor (HCP), I want an email when a visit with me is booked, moved or cancelled by someone else, so that I know about schedule changes without opening the app.

### Stakeholder Notes
- 👤 User: the doctor is often in a clinic with no app open. Push is easy to miss; email is a durable record.
- 🏢 Client: fewer no-shows and surprise gaps for the clinic; reuses the patient email design.
- 🩺 Patient: indirect only (the doctor learns about a cancelled slot sooner). No clinical content in the mail.
- 🚀 NeoCRM/Platform: reuses `renderEmailLayout`, the i18n catalog and the audit log. Per tenant, no tenant-specific code.
- ⚖️ Compliance: the mail carries the patient's name, so it is personal data sent to the treating doctor. Minimise: name, date, time, place only. No diagnosis, study or treatment. Audit-log each send.

### Medical-Industry Trend Check
n/a — internal change; mirrors the existing patient email.

### Acceptance Criteria (each one becomes a tagged test)
- [ ] AC1: A receptionist books a visit with Dr. X → Dr. X gets an email with patient first name + last initial (e.g. Jan K.), date, time and place; the booking stays saved.
- [ ] AC2: A receptionist moves the visit → Dr. X gets an email showing the new time and the old time struck through.
- [ ] AC3: A receptionist cancels the visit → Dr. X gets a cancellation email; the slot is shown as freed.
- [ ] AC4: Dr. X books or changes their own visit → no email to Dr. X.
- [ ] AC5: The email is in the doctor's own language (pl / mx / en), whatever language the patient email uses.
- [ ] AC6: The email contains no diagnosis, study or treatment detail, and each send is written to the audit log.
- [ ] AC7: If the mail provider fails, the booking, move or cancel still succeeds and the failure is logged.
- [ ] AC8: A doctor with no email address gets no mail and no error.

### Decisions (Łukasz, 2026-11-30)
- Patient shown as first name + last initial.
- No .ics for the doctor.
- Delivery goes through the notification engine (notify() email channel), not a dedicated mailer. The engine decides who gets what and when.
- Engine routing is planned first (CORE-333), then built: CORE-3 (dispatcher) and CORE-6 (email adapter) then CORE-334 (minimised per-event email payload) then this story.

### Open Questions
none

### Hand-off
→ Blocked until CORE-3, CORE-6 and CORE-334 are merged. Then `/dev feat doctor-appointment-email`: enable email on appointment_* for doctors, with tests tagged @CORE-332 AC1..AC8.
