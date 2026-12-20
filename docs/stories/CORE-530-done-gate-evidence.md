## Refined User Story: The Done gate can pass for a merged ticket

**Raw input**: "new test and reviewed keep failing; check what is going on and whether it needs fixing." (Łukasz)

### As Łukasz, I want `board close` to accept a merged ticket that has its evidence, so that tickets are not stuck one step before Done

### Acceptance criteria
- [ ] AC1: after the branch is merged and dev has moved on, the live diff against dev is empty, so the facts frozen at needs_review apply (`done-gate-evidence.test.mjs`).
- [ ] AC2: the review is recorded as evidence in the marker, with open code-scanning alerts counted only on files the branch touched (`done-gate-evidence.test.mjs`).

### Out of scope
- Changing the checklist items themselves.
