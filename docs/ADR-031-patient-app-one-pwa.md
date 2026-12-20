# ADR-031 — Patient app: one PWA, `/p` routes, email code sign-in

- Status: accepted (2026-12-18, NEO-333 build, NEO-335)
- Builds on: ADR-030 (patient audience, invite, OTP), ADR-020 (rotating refresh token)

## Context

The patient app prototype (NEO-333, v19) must ship as the product patients use daily. ADR-030 settled the audience and the credentials; this ADR settles the shape of the app and the session.

## Decision

1. **One PWA, one API, one build.** The patient app lives in `apps/pwa` under `/p/...`. A patient is not a staff user with fewer rights: the session role is `patient`, the token audience is `patient`, and `users` / `user_roles` are never touched.
2. **Router guard by principal.** A patient session is sent to `/p`; every staff route refuses it. A staff session is refused on `/p`. Shell, i18n, theme, push and `useApi` are shared.
3. **Sign-in: email code first.** 6 digits, SHA-256 hashed, valid 10 minutes, 5 attempts, one live code per patient. The answer to "send me a code" is identical for known and unknown emails. Magic link stays for the invite (single use); passkey (ADR-030 rule 4) follows after the demo and needs no change here.
4. **Session.** Access token 15 minutes (`aud=patient`), refresh token 30 days, stored as hash in `patient_refresh_token`, rotated on each use; reuse of a rotated token revokes all of the patient's sessions. `patient.token_version` still kills everything.
5. **Alias host later.** An alias hostname (own manifest and icon) served by the same deployment is an optional later step; nothing here depends on it. No second app.
6. **Scope.** Every patient route reads the owner from the token (ADR-030 rule 2), tested with a second patient on a real database.

## Consequences

- A patient who lost the invite email can still get in with the email on file.
- A shared family inbox can request a code for any patient using it. The code goes to the address on file only, and the account holder sees the sign-in in the audit log. Accepted risk, revisit with passkey.
