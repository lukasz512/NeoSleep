## Refined User Story: Patient endpoints scoped to the token owner

**Classification**: auth/security. Implements ADR-030 (owner scope, no id in the URL).

### Acceptance Criteria
- [ ] AC1: Patient A asking for patient B's consent, document or study id gets 404.
- [ ] AC2: A list endpoint returns only the caller's rows when two patients have data.
- [ ] AC3: A patient token of another tenant is rejected, so tenant Y data is unreachable.
- [ ] AC4: A guard fails when a patient route reads an owner id from `req.params`.

### Out of scope
- Writing consents or uploading documents (later slices).
