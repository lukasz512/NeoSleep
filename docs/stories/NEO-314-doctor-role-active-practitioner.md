## Refined User Story: Doctor role needs an active practitioner

**Classification**: security hardening
**Raw input**: Łukasz decided (NEO-310 review) that assigning Doctor must also require an active practitioner whose data consent is not withdrawn.

### As an admin, I want Doctor refused for a user whose practitioner record is inactive or withdrew consent, so that a doctor login never opens patient data for someone who left.

### Stakeholder Notes
- ⚖️ Compliance: GDPR consent withdrawal must block new access grants.
- 🧑‍⚕️ Doctor: an inactive practitioner must not regain a login by a role switch.

### Acceptance Criteria
- [ ] AC1: Setting Doctor on a user whose practitioner is inactive, pending approval or has withdrawn data consent is refused with a field error on Rol.
- [ ] AC2: Setting Doctor on a user with an active practitioner, consent and a signed agreement still works.

### Open Questions
- none (revoked agreement files are not modelled; out of scope)
