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

### Acceptance criteria live in the build tickets
This ticket is the scoping record (decisions D1-D5). Each build ticket owns its criteria, with a test tagged `@<TICKET> ACn` and a real-backend e2e (CORE-182).

| Build ticket | Slice | Criteria |
|---|---|---|
| NEO-286 | Sign-in: invite, visit code, passkey, email code | invited sign-in with session persistence; visit-code registration refuses wrong, expired, reused codes; second factor with email-code recovery |
| NEO-287 | Own records: consents, documents, studies | patient sees only own records, cross-patient 403/404, patient token blocked from staff routes; PDF download; staff-added item appears after reload |
| NEO-288 | Next appointment and treatment plan | matches the clinic calendar and patient card |
| NEO-289 | Questionnaires and data-rights requests | answers show on the clinician card; Request button creates a clinic ticket |
| NEO-290 | Installable PWA shell | installs on iOS and Android; read-only offline cache |

### Decisions (round 2, answered 2026-12-05)
- R1 Visit code: valid 7 days, single use, 5 tries, then a 15-minute lock (D06).
- R2 Rights-request SLA: target 15 calendar days, hard cap 30, patient sees the status (D09).
- R3 Store wrapper (Capacitor vs TWA): decided after the demo. Passkey is not a prerequisite, email OTP works everywhere.
- R4 One ADR "patient auth" (aud claim, token_version, patient_invite, OTP) before NEO-286 starts (D01).
- DPA (data processing agreement, GDPR art. 28) is signed per clinic before real patient data flows: D07.
- Consent withdrawal for every user type lives in the tenant `consent` table (append-only, `withdrawn_at`): D08.

### Round 2 ticket map
Full drafts with ACs: [neo-285-round2-ticket-drafts.md](neo-285-round2-ticket-drafts.md). Not yet on the board (frozen by CORE-350).

| Draft | Team | Topic |
|---|---|---|
| D01 | CORE | ADR patient auth |
| D02-D05 | NEO | aud=patient, patientScope, patient_invite, passkey + email OTP |
| D06 | NEO | visit-code rules and rate limits |
| D07 | CORE | DPA template and gate |
| D08 | CORE | consent withdrawal, all user types |
| D09-D12 | NEO | rights SLA, account deletion, 2FA recovery, privacy notice and store labels |
| D13-D17 | NEO | UX: shell, sign-in, Request sheet, five states and offline, accessibility review |

### Open Questions
- Store wrapper choice (Capacitor vs TWA), after the demo.

### Hand-off
Done: /arch, /perspective legal and /ux assessments. Next: create D01-D17 on the board after the CORE-350 cutover, run D01 (ADR) before NEO-286.
