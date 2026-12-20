## Refined User Story: The board closes merged cards and sweeps stale Needs Review

**Classification**: feature (internal tooling, work board).
**Raw input**: "Board closes cards on merge and sweeps stale Needs Review" (CORE-454). Cards stalled in Needs Review for 70+ days (NEO-133, NEO-205) because closing ran only on /clear and for cards a session had marked `ready-to-close`. Decisions: form core454-r1 (D1 more, D2 more).

### As Łukasz, I want a merged card to close itself when the board already holds its proof, and an abandoned card to leave Needs Review with a reason, so that the column only shows work that waits for me

### Acceptance Criteria
- [ ] AC1: after a green verify, an unmarked Needs Review card whose board data meets the Definition of Done (every AC row has a test or a green check, Artifact link, before/after, no `hold`) is marked `ready-to-close` and closed in the same run (`board-verify.test.mjs`).
- [ ] AC2: an unmarked card with a gap is not closed; it gets one comment that lists the gaps, and not a second one on the next run (`board-verify.test.mjs`).
- [ ] AC3: a card idle 14 days in Needs Review gets one comment that says why and when it returns to Backlog; a card with `hold`, `ready-to-close` or an open PR is left alone (`board-sweep.test.mjs`).
- [ ] AC4: a card idle 7 days after that comment, with no activity since, returns to Backlog with the reason commented; any activity after the comment starts the count again (`board-sweep.test.mjs`).
- [ ] AC5: the board API lets the agent move Needs Review to Backlog and still refuses Needs Review to Done without the label and Done to Backlog (`workBoardClose.spec.ts`, real DB).
- [ ] AC6: a green verify run also closes proven Needs Review cards that passed verification earlier, even with nothing waiting; a red run, a failed card or `hold` closes nothing (`board-verify.test.mjs`).

### Decided without asking
- The ticket key comes from the board's own Verifying list, not from the PR text, so no merge without a key can close anything.
- "Reviewed" and "new test red on old code" stay session-only facts: the unattended path vouches only for what the board holds (AC data, links, before/after, verify, hold).
- Merged cards are never swept; a reopened or reworked card is never auto-closed.
- A card without story tests closes on the green checks (CI, smoke): 1 of 59 verified cards had own tests on the card (2026-12-17).
- Card idle time ignores the sweep's own comments.

### Not in this ticket
- D3 (rules file) and D4 (skin): deferred in the ticket.

### Stakeholder Notes
- 👤 User: Łukasz and the Claude sessions. 🏢 Client / 🩺 Patient / ⚖️ Compliance: no effect. 🚀 Platform: CI and board API only, no tenant data.
