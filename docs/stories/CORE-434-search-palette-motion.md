## Refined User Story: The search palette is calmer and shows Ask AI once

**Classification**: UI change (Cmd+K palette). No API, data or compliance change.
**Users**: every signed-in staff role that may use Ask AI.

### Acceptance Criteria
- [ ] AC1: a search with no hits shows exactly one Ask AI entry (the button in the empty block); the top Ask AI row is gone, and Enter still opens Ask AI.
- [ ] AC2: with hits, the Ask AI row sits apart from the results, under a divider and on a tinted ground.
- [ ] AC3: the panel body eases to its new height and rows fade in and out; reduced motion turns both off.

### Out of scope
- The phone sheet keeps its fixed height.
