## Refined User Story: Patient token audience and requirePatientAuth

**Classification**: auth/security. Implements ADR-030 rule 1.

### Acceptance Criteria
- [ ] AC1: A patient token sent to a staff route is rejected with 403.
- [ ] AC2: A staff token sent to a patient route is rejected with 403.
- [ ] AC3: A patient token whose `token_version` is stale is rejected with 401 on the next patient call.
- [ ] AC4: A valid patient token reaches a patient route and gets its own identity back.

### Out of scope
- Sign-in flows that issue the token (NEO-295, NEO-296).
- Data scoping helper (NEO-294).
