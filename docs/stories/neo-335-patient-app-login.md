## Refined User Story: Patient app 1/4 — sign-in that lasts

### As a patient, I want to sign in with my email and a short code and stay signed in on my phone, so that I can open my patient space without a clinic employee sending a new link every time.

Slice 1 of the patient app (NEO-333 build). ADR-031 holds the architecture.

### Acceptance Criteria
- AC1: A patient asks for a code with their email; the answer is the same whether or not the email is known; a known email gets a 6-digit code by mail.
- AC2: The right code signs the patient in (access token plus refresh token); a wrong code, an old code and a used code are refused with the same error.
- AC3: After 5 wrong tries the code is dead, even the correct one.
- AC4: The refresh token renews the session and rotates; reusing an old refresh token ends that session.
- AC5: Logging out revokes the refresh token; the token_version bump (consent withdrawal) kills every session.
- AC6: Opening the invite link now also gives a refresh token, so the first visit stays signed in.
- AC7: A patient can read only their own data; a second patient with the same calls sees nothing of the first (real DB).
- AC8: In the PWA, a patient session lands on /p and cannot open staff routes; a staff session cannot open /p.
- AC9: The /p/login screen asks for email, then code, in en/pl/mx, with an error state and a resend.
