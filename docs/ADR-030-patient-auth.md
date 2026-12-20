# ADR-030 — Patient auth (separate audience, invite, passkey + email OTP)

- Status: accepted (2026-12-07, NEO-285 round 2, CORE-372)
- Builds on: ADR-020 (JWT + rotating refresh token, `token_version`), ADR-023 (single-use tokenized links, uniform 410)

## Context

Patients reach the clinic today only through tokenized public links. NEO-285 adds the first consumer-grade login on the platform. A patient token accepted by a staff route, or a patient id taken from a URL, is a health-data leak (GDPR Art. 9, LFPDPPP).

## Decision

1. **Separate audience.** Patient JWTs carry `aud="patient"` plus the tenant schema claim. `requirePatientAuth` accepts only that audience; `requireAuth` rejects any non-staff audience. Both run the `token_version` check in `TenantContext.buildContext`. Owner: NEO-293.
2. **Scope from the token.** Every patient route derives `identityId` and tenant from the verified token through one `patientScope` helper, never from a URL or body id. A guard spec fails when a patient route reads `req.params` for an owner id. Owner: NEO-294.
3. **`patient_invite` table.** Stores a SHA-256 hash only; the raw token travels in the URL fragment; every failure is the same 410 `LINK_INVALID` (ADR-023). Owner: NEO-295.
4. **Sign-in.** Passkey (WebAuthn) as the second factor on `patient_webauthn_credentials`, email one-time code on `magic_link_tokens`. OTP is a full login path, not only a fallback, because WebAuthn is weak inside Capacitor/TWA wrappers (wrapper choice after the demo). OTP: 6 digits, hashed, valid 10 minutes, 5 attempts. Owner: NEO-296.
5. **Visit-code registration.** Valid 7 days, single use, 5 tries, then a 15-minute lock; rate limits per IP and per account. Owner: NEO-297.
6. **`token_version` bump** on consent withdrawal and account deletion, so every open session dies on its next call. Owners: CORE-374 (withdrawal), NEO-299 (deletion).
7. **2FA recovery** by email OTP only; no self-service email change. Owner: NEO-300.
8. **Legal gates.** DPA signed per clinic before real patient data flows (`dpa_signed_at`): CORE-373. Rights-request SLA (15 days target, 30 hard cap): NEO-298. Privacy notice and store labels: NEO-301.

## Door-preservation check

- **FHIR**: `patient` + `identities` stays the FHIR Patient shape; no auth field is added to clinical tables.
- **DID / Web3**: credentials live in their own tables, so `identities` can still gain a `did` field.
- **SOC 2 / ISO 27001**: every auth event writes `audit_log`; secrets are stored hashed.
- **Enterprise**: audience separation keeps patient and staff surfaces auditable apart.

## Consequences

- A patient token on a staff route is 403, and a staff token on a patient route is 403.
- Store wrapper choice (Capacitor vs TWA) stays open until after the demo; nothing here depends on it.
