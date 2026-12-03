## Refined User Story: Patient mobile app (PWA)

**Classification**: feature (new identity type gets a login, new app surface, new health-data exposure).
**Raw input**: Patient app. Login with 2FA and Google. For now the patient sees own consents, documents, studies (badania). What else? Needed for the demo, mobile PWA, later wrapped for Google Play / App Store. Modern, fast, collects patient data well, no bottlenecks.

### As a patient, I want to sign in securely and see my own treatment record, and give my clinic data, so that I stay informed and my care team has what it needs.

### Stakeholder Notes
- User (patient): today reaches the clinic only through tokenized public links (`/q`, `/a`, `/d`, `/sign`); no account, no history, no way back to a signed consent.
- Client (clinic / tenant): a patient app is a retention and adherence lever (device use, follow-up visits) and cuts front-desk calls ("where is my report?").
- Patient: direct. Shows sleep-study results and therapy data; wrong scoping = health-data leak. Self-reported data (questionnaires, symptoms) feeds clinical decisions.
- NeoCRM/Platform: first consumer-grade login on the platform; auth, 2FA and the store wrapper are reusable by every tenant. Build once, brand per tenant via `app_config`.
- Compliance: health data, GDPR Art. 9 / LFPDPPP (MX). Needs legal review for: 2FA recovery, consent withdrawal from the app, data export/erase requests, store privacy labels.

### Medical-Industry Trend Check
n/a for this pass — patient-journey benchmarks to be gathered when scope is decided.

### What the patient could see (proposal, to be decided)
Core (asked for): consents, documents, studies.
Candidates: next appointment + reschedule/cancel; care team (doctor, clinic, contact); treatment plan and device (CPAP/oral appliance) status; order/delivery tracking; questionnaires to fill (ESS, STOP-Bang, follow-ups); symptom/sleep diary; device data (compliance hours, AHI) if integrable; education content (Resources library); messages with the clinic; notifications/reminders; profile and data rights (export, withdraw consent, delete).

### Decisions (round 1, answered 2026-12-03, all recommended variants)
- D1 Account: clinic invitation is the default; a patient without a link registers with a visit/QR code from the clinic.
- D2 2FA: passkey (biometrics) as the second factor, email one-time code as fallback and recovery.
- D3 Demo screens: consents, documents, studies + next appointment, treatment plan, questionnaires. Messages and device data after the demo.
- D4 Data capture: questionnaires assigned by the clinic + short contextual questions after a visit. No sleep diary.
- D5 Patient rights: a "Request..." button creates a ticket for the clinic (withdraw consent, export, delete account), handled manually within an SLA.

### Acceptance Criteria (each becomes a tagged test, `@NEO-285 ACn`)
- [ ] AC1 A patient invited by the clinic opens the link, signs in with Google or registers a passkey, and lands on home; after reload the session persists.
- [ ] AC2 A patient without a link registers with a visit code; a wrong, expired or reused code is refused and links nothing.
- [ ] AC3 Sign-in requires a second factor (passkey, else email code); a patient who lost the passkey recovers through the email code.
- [ ] AC4 A patient sees only their own consents, documents and studies; another patient's id returns 403/404 (real DB), and the patient token cannot call staff routes.
- [ ] AC5 A patient opens a signed consent or document and downloads it as PDF.
- [ ] AC6 A staff member adds a study or document; the patient sees it after reload with no manual step.
- [ ] AC7 A patient sees the next appointment and the treatment plan, matching what the clinic sees on the calendar and patient card.
- [ ] AC8 A patient fills an assigned or post-visit questionnaire; the answers show on the clinician's patient card.
- [ ] AC9 A patient taps "Request..." (withdraw consent, export, delete) and the clinic sees a ticket.
- [ ] AC10 The app installs to the home screen on iOS and Android; offline it opens a read-only cached view.

### Open Questions (round 2)
- Visit code: validity period and single use (D1).
- SLA for rights requests (D5), needs `/perspective legal`.
- Store wrapper choice (Capacitor vs TWA) and passkey support inside it, after the demo.

### Hand-off
→ `/arch assess patient-auth` (identity, 2FA, session scope, patient↔practitioner)
→ `/perspective legal` (health data in a store app, consent withdrawal)
→ `/ux` (mobile-first shell, native-feel navigation)
