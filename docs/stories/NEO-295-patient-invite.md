## Refined User Story: Clinic invitation link for the patient app

**Classification**: auth/security. Implements ADR-030 rule 3 (single-use invite, hash only, token in the URL fragment, uniform 410).

### Acceptance Criteria
- [ ] AC1: A valid invite signs the patient in once; the second use returns 410 LINK_INVALID.
- [ ] AC2: An expired or unknown token returns the same 410 body.
- [ ] AC3: Only the SHA-256 hash of the token is stored (DB test).
- [ ] AC4: The clinic sees the invite status on the patient card.

### Out of scope
- Second factor after the invite (NEO-296).
- Visit-code registration (NEO-297).
- The patient-app screens (NEO-303).
