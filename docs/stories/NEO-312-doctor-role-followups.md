## Refined User Story: Doctor role follow-ups (review of NEO-310)

**Classification**: refactor + test
**Raw input**: Łukasz approved three fixes from the NEO-310 code review.

### As an admin reviewing the audit log, I want a role change to show the old and the new role, so that a promotion to Doctor can be reconstructed.

### Stakeholder Notes
- ⚖️ Compliance: Doctor grants access to patient data; the audit entry must show who held which role before.
- 🚀 NeoCRM/Platform: the comment in UpdateUserCommand must match the NEO-310 exception.

### Acceptance Criteria
- [ ] AC1: Changing a user's role writes the previous role to the audit entry's before-state next to the new role.
- [ ] AC2: Editing other fields of an existing doctor who has no signed agreement still saves, with the role sent unchanged.

### Open Questions
- none
