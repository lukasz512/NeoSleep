## Refined User Story: Admin can restore the Doctor role

**Classification**: bugfix + rule change
**Raw input**: Łukasz: a user who was a doctor before cannot be switched back to Doctor in Edit user; the form offers the role but saves fail with a generic "Revisa este campo". Decision: allow it, safely.

### As an admin, I want to set a user's role to Doctor when they already have a practitioner record and a signed partner agreement, so that a former doctor can be restored without a new invitation, and nobody skips the consent capture of ADR-014.

### Stakeholder Notes
- 👤 User: the form offered a role the API always refused, with a message that named no cause.
- 🏢 Client: the tenant can restore a doctor's access without repeating onboarding.
- 🩺 Patient: no direct effect; a doctor login without a linked practitioner would see no patients, so the link is required.
- 🚀 NeoCRM/Platform: one rule in UpdateUserCommand, enforced on the server; the form only hides options.
- ⚖️ Compliance: Doctor is never assigned without a signed partner agreement on file (ADR-014, GDPR); admin-only, consistent with NEO-266.

### Acceptance Criteria
- [ ] AC1: An admin changes a user who has a practitioner record and a signed partner agreement to Doctor, and the save succeeds.
- [ ] AC2: An admin changing a user without a practitioner record or a signed agreement to Doctor gets a field error on Role with a message saying an invitation is needed, and the role stays unchanged.
- [ ] AC3: A manager cannot assign Doctor (403), even for an eligible user.
- [ ] AC4: In Edit user a manager does not see Doctor in the role list, unless the user already is a doctor.

### Open Questions
- none
