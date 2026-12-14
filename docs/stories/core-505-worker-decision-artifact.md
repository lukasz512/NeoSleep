## Refined User Story: Nightly worker leaves a decision form, not a dead card

**Classification**: feature (internal dev tooling)
**Platform vs. client**: platform

### As Łukasz reviewing the nightly worker in the morning, I want an open product question to arrive as a clickable decision form, so that one click lets the next run continue instead of the card dying as `Blocked:`.

### Acceptance Criteria
- [ ] AC1 An open product/business question never ends a run with `Blocked:`; the card gets a `Decision needed:` comment with a decision-form Artifact link.
- [ ] AC2 Questions a test can settle are listed under `defaults`, not asked.
- [ ] AC3 When the answers do not change what gets built, the run continues on the recommended options and says so.
- [ ] AC4 A card whose latest comment starts with `[decision-form]` is read first on the next run.
- [ ] AC5 Compliance-scope and self-check blocks stay `Blocked:`.

### Proof
The skill is prose, not code. AC1-AC5 are proved by a dry-run on a ticket with an open question (CORE-505 follow-up).
