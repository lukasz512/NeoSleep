## Refined User Story: Doctor role message says "active"

**Classification**: refactor (wording only, no behavior change)
**Raw input**: two nits from the NEO-314 code review.

### As a developer reading logs, I want the server message to say an active practitioner is needed, so that a rejected doctor promotion is understood.

### Acceptance Criteria
- [ ] AC1: The 400 on role "doctor" for an ineligible user names an active practitioner record in its message, and the field is still "role".

### Open Questions
- none
