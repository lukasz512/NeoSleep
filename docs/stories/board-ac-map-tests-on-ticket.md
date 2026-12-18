## Refined User Story: Tests visible on board tickets (CORE-329)

**Classification**: feature
**Raw input**: Tests must be visible on tasks on the board; review tickets on the board, not only in VS Code chats. Design approved: https://claude.ai/artifact/3DndXwwisyB9BvPTLixQNZ (stage 1 of 3; stage 2 = CORE-330, stage 3 = CORE-331).

### As the platform owner (and later a reviewer on a team), I want each ticket to show its acceptance criteria with the tests that prove them and their last status, so that I can review a change on the board without opening the VS Code session.

### Stakeholder Notes
- User: reviewer/owner reads AC → tests → status on the card and dialog; today the map exists only in the local quality-gate marker.
- Client: internal tooling, no tenant-facing effect.
- Patient: no downstream patient effect.
- NeoCRM/Platform: the board is platform-level (`platform` schema); `ac_map` is generic and serves every team.
- Compliance: no early flags; test names and file paths only, no personal data.

### Medical-Industry Trend Check
- n/a — internal change

### Acceptance Criteria
- [ ] Migration 072 adds `platform.work_item.ac_map` JSONB (nullable), shape `[{ac, tests:[{name,file,status}]}]`; old migrations untouched.
- [ ] Moving a ticket to needs_review with a map stores it; the API rejects a malformed map (400).
- [ ] Legacy shapes (`testCoverageMap` `[{ac,tests:[string]}]` and `verify_results` `{ac,test,status}`) are normalized to the new shape on read.
- [ ] board-verify writes per-test status (pass/fail/skipped) into `ac_map`, not one shared test for all ACs.
- [ ] A ticket in needs_review/verifying with an AC that has no tests is flagged as "missing tests" in the API response.
- [ ] The card and dialog show AC → tests → status and the missing-tests alert.
- [ ] API integration tests run against a real DB (no mocks).
- [ ] New UI strings exist in en, pl and mx.

### Open Questions
- none (all five product decisions were answered in decision-form board-refactor-r1)

### Hand-off
→ `/arch assess` skipped: the design artifact already covers the schema. → `/dev feat` after plan approval.
