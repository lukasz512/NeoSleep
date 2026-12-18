# NEO-285 round 2: ticket drafts D01-D17

Source: /arch, /perspective legal and /ux assessments of NEO-285, plus the round 2 decisions in [neo-285-patient-app-scoping.md](neo-285-patient-app-scoping.md).

## Why these are files and not board cards

The work board was frozen on the dev API when these were written (`503: moved to prod`, CORE-350 board-to-prod migration). Once the cutover gives a prod token and `.claude/local/board.json` is repointed, create each card from its block below, one plain command per draft:

```
pnpm board create --team <TEAM> --later --title "<TITLE>" --body-file <body.md>
```

Replace `<TICKET>` in the ACs with the new key. Then comment the list on NEO-285 and add the round 2 points to NEO-286, NEO-289 and NEO-290.

Round 2 decisions encoded below: visit code valid 7 days, single use, 5 tries then 15-minute lock (D06); rights-request SLA target 15 days, hard cap 30, patient sees status (D09); store wrapper decided after the demo, passkey not a prerequisite (D05); one ADR before NEO-286 (D01).

---

## D01 (CORE): ADR: patient auth (aud claim, token_version, patient_invite, OTP)

## Problem
Patient login is the first consumer-grade auth on the platform (NEO-285 /arch). Several structural choices are costly to reverse and must be fixed before NEO-286 starts.
## Change
Write ADR "Patient auth" in docs/, following ADR-020 and ADR-023. Decide and record: separate JWT audience (aud=patient) and requirePatientAuth; patient_invite table (hash only, token in URL fragment, uniform 410); passkey plus email OTP on the scaffold tables patient_webauthn_credentials / magic_link_tokens; token_version bump on consent withdrawal and account deletion; rate limits per IP and per account; visit-code rules (7 days, single use, 5 tries, 15 min lock); OTP as a full login path because WebAuthn is weak in Capacitor/TWA wrappers (wrapper choice after the demo). Add the door-preservation check (FHIR Patient, DID slot, SOC2).
## Done when
- ADR merged and linked from NEO-286..290.
- Every rule above has a named owner ticket.
- AC1: a test in the doc-check suite fails if the ADR file is missing, tagged @NEO-ADR-patient-auth AC1 (story coverage).

---

## D02 (NEO): Patient JWT aud=patient and requirePatientAuth middleware

## Problem
A patient token that a staff route accepts is a health-data leak. Today requireAuth checks signature and expiry only; there is no audience separation (NEO-285 /arch A1).
## Change
Issue patient JWTs with aud="patient" and the tenant schema claim. Add requirePatientAuth (accepts only aud=patient). Make requireAuth reject any non-staff aud. Both paths still run the token_version check in TenantContext.buildContext.
## Done when
- AC1: a patient token on any staff route returns 403.
- AC2: a staff token on a patient route returns 403.
- AC3: a patient token with a stale token_version returns 401 on the next call.
- Tests are real-DB integration tests tagged @<TICKET> ACn.

---

## D03 (NEO): patientScope helper: scope every patient query by token identityId

## Problem
Patient endpoints could take a patient id from the URL, which makes cross-patient reads one typo away (NEO-285 /arch A2).
## Change
Every patient route derives identityId and tenant schema from the verified token, never from a URL or body id. One shared helper (patientScope) wraps withTenant and filters by identity_id; routes may not query without it. Add a guard spec that fails when a patient route reads req.params for an owner id.
## Done when
- AC1: patient A requesting patient B's consent, document or study id gets 404.
- AC2: a list endpoint returns only the caller's rows, with two patients seeded.
- AC3: a patient of tenant X cannot read tenant Y data (token schema claim).
- Real-DB tests tagged @<TICKET> ACn.

---

## D04 (NEO): patient_invite table with issue and redeem endpoints

## Problem
The existing invite_tokens table has a user_id FK to staff users, so it cannot invite a patient. The invite link /p#<token> has no backing store (NEO-285 /arch A3).
## Change
New numbered migration: patient_invite (token_hash SHA-256, patient_identity_id FK, expires_at, used_at, created_by, created_at), indexed on hash and identity. Staff endpoint issues an invite and returns the link /p#<token>; redeem endpoint is single use with uniform 410 LINK_INVALID (ADR-023). Audit_log entry on issue and redeem. Invite emailed via the existing email package.
## Done when
- AC1: a valid invite signs the patient in once; the second use returns 410.
- AC2: an expired or unknown token returns the same 410 body.
- AC3: only the hash is stored (DB test).
- AC4: the clinic sees the invite status on the patient card.
- Tests tagged @<TICKET> ACn.

---

## D05 (NEO): Patient sign-in: passkey and email OTP

## Problem
The second factor (D2) has scaffolds but no wiring: patient_webauthn_credentials and magic_link_tokens exist unused. OTP must also work as a full login path, because passkeys are weak inside store wrappers (NEO-285 /arch A4).
## Change
Wire the scaffold tables. Passkey register and assert endpoints (WebAuthn). Email OTP: 6 digits, stored hashed, 10 minute expiry, 5 attempts, then the code is dead. OTP serves both as fallback and as recovery. No new tables unless the scaffolds lack a column (new migration then).
## Done when
- AC1: a patient registers a passkey and signs in with it.
- AC2: a wrong OTP 5 times kills the code; the 6th try needs a new one.
- AC3: an expired OTP is refused with an actionable message.
- AC4: OTP-only login works with no passkey registered.
- Tests tagged @<TICKET> ACn.

---

## D06 (NEO): Visit-code rules and rate limits

## Problem
Round 2 decision: the visit code is the only registration path for a patient without an invite (D1). Without hard limits it is guessable, and OTP and login need throttling too.
## Change
Visit code: valid 7 days, single use, 5 wrong tries then a 15 minute lock, carries no personal data. Rate limits per IP and per account on visit code, OTP request and OTP verify. Uniform error body so a wrong code does not reveal whether a patient exists. Staff can reissue a code from the patient card.
## Done when
- AC1: a code works once; reuse is refused.
- AC2: a code older than 7 days is refused.
- AC3: 5 wrong tries lock the visit-code path for 15 minutes; a correct code is also refused while locked.
- AC4: the OTP request rate limit returns 429 with a retry hint.
- Tests tagged @<TICKET> ACn; builds on the patient auth ADR.

---

## D07 (CORE): DPA template (EN/PL/MX), sub-processor list and dpa_signed_at gate

## Problem
GDPR art. 28 / LFPDPPP: NeoSleep is the processor, each clinic the controller. No real patient data may flow before a Data Processing Agreement (DPA, umowa powierzenia) is signed; none exists yet.
## Change
Write a DPA template (EN, PL, MX variants) in docs/legal/: subject, purposes, data categories incl. health data (Art. 9), security measures (Art. 32), breach notice window, audit rights, return/deletion on exit. Add the sub-processor list (Supabase, GCP Cloud Run, Resend, any AI provider) with region and purpose, and a rule: a new sub-processor means notifying tenants. Add a tenant onboarding checklist item "DPA signed" that blocks go-live of the patient app for that tenant.
## Done when
- AC1: template and sub-processor list merged; legal review noted on the ticket.
- AC2: patient app invite endpoint refuses (clear error) for a tenant without dpa_signed_at in app_config.
- Test tagged @<TICKET> ACn.

---

## D08 (CORE): Consent withdrawal for every user type

## Problem
Withdrawing consent (GDPR art. 7(3)) must be possible for every kind of user, as easy as giving it. The consent table allows entity_type practitioner|patient|lead only, so staff cannot withdraw, and withdrawal does not cut access.
## Change
Keep storage in the tenant consent table: append-only, withdrawn_at set, never deleted. New numbered migration extends entity_type CHECK with 'user'. One service withdrawConsent(entityType, id, purpose) writes withdrawn_at, syncs patient.data_consent_withdrawn_at, bumps token_version (sessions die), writes audit_log. Same endpoint path for patient, practitioner, lead, staff.
## Done when
- AC1: withdrawal for each of the four entity types sets withdrawn_at and keeps the row.
- AC2: the next API call with an old token returns 401.
- AC3: a withdrawn purpose blocks the dependent processing (e.g. no questionnaire invite).
- AC4: audit_log has one entry per withdrawal.
- Real-DB tests tagged @<TICKET> ACn.

---

## D09 (NEO): Rights-request SLA tracking and patient-visible status

## Problem
D5: the patient's "Request..." button creates a clinic ticket. GDPR art. 12(3) gives one month to answer; LFPDPPP ARCO gives 20 working days to reply. Without a clock and visible status, deadlines are missed silently.
## Change
Round 2 SLA: target 15 calendar days, hard cap 30. Rights request = support_ticket with type (withdraw_consent, export, delete_account), due_at (+15d) and hard_due_at (+30d). Clinic list sorted by due date, warning chips at 10 days and overdue. Patient sees status (received, in progress, done) in Profile. Email to the patient on each status change.
## Done when
- AC1: creating a request sets due_at and hard_due_at from created_at.
- AC2: a request past due_at shows overdue on the clinic list.
- AC3: the patient sees the current status after reload.
- AC4: closing a request emails the patient and writes audit_log.
- Real-backend e2e tagged @<TICKET> ACn.

---

## D10 (NEO): Account deletion semantics (revoke credentials, keep clinical record)

## Problem
"Delete account" is ambiguous. GDPR art. 17 does not override the statutory duty to keep the clinical record, and the platform forbids hard deletes on consent, audit_log and observation.
## Change
Define and implement account deletion = remove app access and credentials (passkeys, OTP, sessions, invite tokens), keep the clinical record for the statutory period, anonymize nothing the law requires. Done by the clinic from the rights request, one action: deletes credentials, bumps token_version, sets patient.app_access_revoked_at, writes audit_log. The patient is told in plain words what stays and why, before confirming.
## Done when
- AC1: after deletion the old token returns 401 and login fails with the generic message.
- AC2: encounters, consents and studies remain intact (DB test).
- AC3: the confirm dialog text states what is kept; it is in i18n en/pl/mx.
- AC4: audit_log records who and when.
- Tests tagged @<TICKET> ACn.

---

## D11 (NEO): 2FA recovery by email OTP

## Problem
A patient who loses the phone loses the passkey. Recovery is the classic account-takeover door, and for health data a weak recovery is a breach (GDPR art. 32).
## Change
Recovery is only email OTP to the address on file. An email change is never self-service: the clinic changes it and an audit_log entry (who, old, new, when) is written, plus a notice to the old address. After recovery all existing passkeys and sessions are revoked (token_version bump) and the patient must register a new passkey. Recovery attempts share the OTP rate limits.
## Done when
- AC1: recovery by email OTP signs in and revokes the old passkeys.
- AC2: a patient cannot change their own email through the API (403).
- AC3: a clinic email change writes audit_log and notifies the old address.
- AC4: old sessions return 401 after recovery.
- Tests tagged @<TICKET> ACn.

---

## D12 (NEO): Per-tenant privacy notice and store privacy labels

## Problem
Apple and Google refuse a health-data app without a privacy policy and accurate privacy labels. GDPR art. 13 and LFPDPPP require a privacy notice naming the controller (the clinic), not NeoSleep.
## Change
Per-tenant privacy notice, rendered from app_config (controller name, DPO contact, jurisdiction, retention) in en/pl/mx; linked on the login screen and in Profile. Write the store label answers once in docs/legal/store-privacy-labels.md: data types collected = health data, email, name, linked to identity, no tracking, no third-party ads; Google Data safety form equivalent. Notice version is stored with consent so a change triggers re-acceptance.
## Done when
- AC1: the notice shows the tenant's own controller name and DPO contact.
- AC2: a second tenant with another palette and name renders its own notice.
- AC3: the label doc is merged and matches the data the app really collects.
- AC4: bumping the notice version asks the patient to accept again.
- Tests tagged @<TICKET> ACn.

---

## D13 (NEO): Patient app shell and config-driven bottom navigation

## Problem
The patient app needs a shell that feels native and calm, with one primary action per screen. Hardcoded navigation breaks white-label (CLAUDE.md rule 2).
## Change
Patient shell: VBottomNavigation with Home, Documents, Questionnaires, Profile, items from config (labels in i18n, icons and order from app_config, feature flags hide items). Home shows next appointment and treatment plan first, one primary action. Warm tone, no diagnostic or urgency wording. Sibling shells and styles reused (see apps/pwa), Vuetify only.
## Done when
- AC1: the nav items come from config; disabling a flag hides the item.
- AC2: Home shows the next appointment as the dominant element at 375px.
- AC3: each nav target is reachable with a touch target of at least 44px.
- AC4: no hardcoded user-facing string (en/pl/mx parity).
- Real-backend e2e with a screenshot, tagged @<TICKET> ACn.

---

## D14 (NEO): Patient sign-in screens (passkey button and email code)

## Problem
An anxious or tired patient signs in at 11pm. A sign-in screen with several equal buttons and a cramped OTP field makes them give up.
## Change
Sign-in screen: one big primary button "Sign in with Face ID / fingerprint" (passkey); below it a clearly secondary link "Email me a code". OTP screen: six cells, inputmode=numeric, autocomplete=one-time-code, auto-advance, paste support, resend timer, errors that say what happened and what to do. Never auto-submit before 6 digits. Visit-code entry as a third, quiet path. Privacy notice link visible.
## Done when
- AC1: the passkey button is the dominant element; OTP is secondary.
- AC2: iOS and Android offer the code from the SMS/mail keyboard suggestion (autocomplete attribute present).
- AC3: wrong, expired and locked codes each show a distinct message with a next step.
- AC4: all controls have visible labels; 44px targets.
- e2e on 375px with screenshots, tagged @<TICKET> ACn.

---

## D15 (NEO): Request... bottom sheet and Profile status card

## Problem
The "Request..." flow (D5) touches irreversible things: withdrawing consent, exporting, deleting access. A single tap must not trigger one, and the patient must see what happened afterwards.
## Change
Profile holds a "Request..." entry opening a bottom sheet with three choices (withdraw consent, get my data, delete my account). Each leads to a confirm step stating plainly the effect and the SLA (15 days target). Never pre-checked, no dark patterns. After sending, a status card stays in Profile (received, in progress, done) with the date. Uses the rights-request ticket ticket from the SLA work.
## Done when
- AC1: no request is created without the confirm step.
- AC2: the confirm text names the effect and the response time.
- AC3: the status card remains visible after reload and after sign-out/in.
- AC4: withdraw-consent copy states what stops working.
- e2e real backend with screenshots, tagged @<TICKET> ACn.

---

## D16 (NEO): Five states and offline banner for patient screens

## Problem
In a medical product an empty or failed screen reads as "my data is gone". Offline in a bedroom with weak wifi is normal for this audience.
## Change
Every patient screen (documents, studies, consents, questionnaires, appointment) handles five states: loading (skeleton after 200ms), empty (icon, honest reason, next action), error (what happened and what to do, retry), success, disabled (with why). Offline: a banner "Data from {date}, read-only", cached reads only, write actions disabled with an explanation. Shared components, not per-screen copies.
## Done when
- AC1: each screen has a test for its empty state with icon, reason and action.
- AC2: a failed request shows a retry that works.
- AC3: offline shows the banner with the last-sync date and disables write buttons.
- AC4: skeletons match content shape (screenshot review).
- Tests tagged @<TICKET> ACn.

---

## D17 (NEO): Accessibility, white-label and tone review

## Problem
Healthcare users have higher rates of visual, motor and cognitive limits, and the app is white-label and warm in tone. Without a closing review, these slip.
## Change
Pre-release review pass for the whole patient app: contrast at least 4.5:1 and text at least 16px, 44px targets, browser zoom 200% with no horizontal scroll, prefers-reduced-motion respected, focus states, aria-labels on icon buttons, dark mode. White-label check with a second palette and tenant name. Copy audit: plain language, no diagnostic claims, no urgency or outcome guarantees. Fixes land in the owning tickets or in this one.
## Done when
- AC1: an automated axe check passes on every patient screen.
- AC2: a second palette screenshot set shows no unreadable text.
- AC3: zoom 200% e2e shows no horizontal scroll.
- AC4: a copy review checklist is attached to the ticket and signed off.
- Tests tagged @<TICKET> ACn.

