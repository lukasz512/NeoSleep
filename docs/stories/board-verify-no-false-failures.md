## Refined User Story: Board verify stage reports no false failures (CORE-300)

**Classification**: feature (internal tooling)
**Raw input**: "234 is in done - it shows pruebas fallidas. Make sure the ticket passes its tests. Make sure the tests are valid. The tooling bug without a ticket: create it, let's clean it up, ask questions, we want it robust."

### As Łukasz reviewing the work board, I want the "tests failed" mark to appear only when a test really failed, so that I can trust the mark and the nightly worker does not spend its runs on fix tickets for failures that never happened.

### What happened
- `board-verify.mjs` runs `pnpm test`, a script the repo root does not define. The command exits 1 before any test starts (`ERR_PNPM_NO_SCRIPT`), and the script reports that as a failed test suite.
- 14 tickets carry a false `fail` mark and each got a fix ticket in Approved (CORE-234 → CORE-285, CORE-297 → CORE-299, and 12 more). Every merge to dev adds another pair.
- The verify workflow has no database service, so the full suite could not run there even with the right command.
- Every acceptance criterion row reads "Full test suite": the card does not say which test proves which criterion.
- Second bug: the light handover (`build.mjs light --post`) posts its comment and only then learns that Needs Review requires an artifact link (CORE-277), so it fails after leaving the comment.

### Stakeholder Notes
- 👤 User: Łukasz and the sessions; a false red mark costs review time and hides real failures.
- 🏢 Client: none directly; platform-internal board (`platform.work_item`).
- 🩺 Patient: no downstream patient effect.
- 🚀 NeoCRM/Platform: the board and the nightly worker are shared by every tenant's work, so this is CORE.
- ⚖️ Compliance: no early flags; no tenant or patient data involved.

### Medical-Industry Trend Check
- n/a — internal tooling change.

### Acceptance Criteria
- [ ] A check that could not run (missing command, infrastructure error, no result yet) is reported as an error: no ticket is marked failed, no fix ticket is opened, and the workflow run is red.
- [ ] A broken verify run can be voided through the board API: its false marks are cleared, untouched fix tickets it opened are canceled with a comment, and tickets still in Needs Review are verified again. No hand SQL.
- [ ] After the void, CORE-234 and CORE-297 no longer show a failed mark, and none of the 14 false fix tickets is left in Approved.
- [ ] A refused light handover leaves no comment on the ticket.
- [ ] ~~A non-UI change reaches Needs Review through the light handover in one call with one comment.~~ Retired with the light handover (CORE-278).
- [ ] CLAUDE.md no longer names a test command that does not exist.

### Decided by default — a test proves it
- A check that cannot run is never a `fail` (board-verify.test.mjs).
- The void only cancels a fix ticket nobody touched: still Approved, no branch (workBoard.spec.ts, real DB).
- The light handover moves the ticket first and comments only after the move succeeded (handover test).

### Decided by Łukasz (decision form core300-r1, 2026-11-28)
- **D1 — cancel and self-clean.** All 14 false fix tickets are canceled. Voiding a run clears its marks and cancels the fix tickets nobody touched, now and for any later broken run.
- **D2 — CI + smoke, a test per criterion.** Verify reads the dev commit's `CI` run and `Post-deploy smoke test (dev)` instead of running tests. The per-criterion test map on the card is a second, separate change.
- **D3 — no page, before/after on the card.** The before/after goes into the card's own `before_after` field and the work item dialog shows it. The "no page" half is superseded: CORE-278 (Łukasz, 2026-11-29) made the full Artifact mandatory for every task, so Needs Review still needs the `artifact` and `ci` links.
- **D4 — fix ticket after the second failed run.** A first red run keeps the card in Verifying. Only a second, different red run marks it failed and opens the fix ticket in Approved.

### Acceptance Criteria added by the answers
- [ ] Verify marks a ticket passed only when `CI` and the dev smoke test are both green for the dev commit; a running check posts nothing.
- [ ] The same red run reported twice counts once; a second, different red run marks the ticket failed and opens one fix ticket.
- [ ] A move to Needs Review stores the `before_after` text on the card; the text never replaces the artifact link (CORE-278).
- [ ] The work item dialog shows the before/after, one row per line.

### Open Questions
- none

### Hand-off
→ `/dev`. Follow-up ticket: the per-criterion test map (D2, second part).
