## Refined User Story: The agent closes a ticket when the Definition of Done is met

**Classification**: workflow change (board API, `pnpm board`, hooks).
**Users**: Łukasz (stops closing tickets by hand), Claude Code sessions. No tenant, patient or compliance impact.

### Acceptance Criteria
- [ ] AC1: `.claude/done-checklist.json` lists the 7 Definition-of-Done items, and `done-gate.mjs` reports every missing one; a docs-only diff needs no new test, a `hold` label always refuses.
- [ ] AC2: the gate fails a change whose test commit does not precede the code commit, or whose new test passes on the base code (not red first).
- [ ] AC3: the board API lets a session move Needs Review → Done only with an evidence payload on a ticket that passed verification, has an artifact, before/after and a complete AC map, and no `hold` label; anything else is refused and the ticket stays put.
- [ ] AC4: `pnpm board close <KEY>` runs the gate, sends the evidence, and when items are missing comments the gap list and leaves the ticket in Needs Review.
- [ ] AC5: the SessionEnd hook (on /clear) runs the same close for the ticket of the session's branch; a red verification still reopens a closed ticket.
- [ ] AC6: a daily digest lists tickets the agent closed, with their evidence and a reopen command.

### Out of scope
- Closing without a merged dev commit (item 6 stays mandatory).
