## Refined User Story: CORE-736 verify circuit breaker

**Classification**: bug (work board)
**Raw input**: one red dev smoke/deploy created 56 "Fix failed verification" cards, one per ticket (Łukasz, 2026-12-27).

### As Łukasz, I want one red run to produce one fix card so that Approved is not flooded with identical work.

### Decisions
- D1 While a fix card from a failed verification is open in a team, a further failing ticket joins it (comment on the card, `fix_item` points to it) instead of opening a new one.
- D2 The 55 existing duplicates are canceled on the live board (data work, not code, so no AC) only after Łukasz confirms the list (cancel needs his confirmation by board rule).

### Stakeholder Notes
- 👤 User: a clean Approved column.
- 🏢 Client: no tenant-facing effect.
- 🩺 Patient: no downstream patient effect.
- 🚀 NeoCRM/Platform: board-verify stays one card per incident.
- ⚖️ Compliance: no early flags.

### Acceptance Criteria
- [ ] AC1 One red run that fails several tickets yields exactly one open fix card, and every failed ticket points to it.

### Open Questions
none
