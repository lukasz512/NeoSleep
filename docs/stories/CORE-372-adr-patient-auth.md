## Refined User Story: ADR for patient auth

**Classification**: docs/architecture. Fixes the costly-to-reverse choices before NEO-286 starts.

### Acceptance Criteria
- [ ] AC1: ADR-030 exists and names an owner ticket for every rule (aud claim, patientScope, patient_invite, passkey + OTP, visit code, token_version, recovery, legal gates).

### Out of scope
- Implementation of each rule; it lives in the owner tickets.
