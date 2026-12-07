## Refined User Story: Work board refactor, step 1 (tooltips, animation, undo)

**Classification**: feature
**Raw input**: Improve the PWA board: better animation, a context menu on every card, tooltips on the list icons, check whether 10 statuses is too many, a complete refactor closer to market apps.

Series (decisions board-refactor-r1): CORE-405 tooltips + animation + undo (this story), CORE-406 context menu with S/P/A/L, CORE-407 card with max 3 icons + hover card, CORE-408 statuses 10 to 6 (ready for worker becomes In progress; worker and agents take tasks only from In progress), CORE-409 drag and drop library (status change only), CORE-410 split WorkItemDialog.

### As a platform staff member, I want every board mark explained and every move reversible so that I understand the board and can act without fear of mistakes.

### Stakeholder Notes
- User: platform staff (Łukasz, agents) read marks daily; native `title` is slow, unavailable on touch and keyboard.
- Client: no tenant impact, internal tool.
- Patient: no downstream patient effect.
- NeoCRM/Platform: same patterns (tooltip, undo snackbar) reusable by other lists.
- Compliance: no early flags.

### Medical-Industry Trend Check
- n/a, internal change

### Acceptance Criteria (each one becomes a tagged test)
- [ ] AC1: Staff hover or keyboard-focus any icon or mark on a card → a tooltip names it and its state.
- [ ] AC2: Staff move a card to another column → the card animates to the new column, and the new place is still correct after a reload.
- [ ] AC3: With prefers-reduced-motion on, a move or a list refresh runs without transitions.
- [ ] AC4: Staff move a card → a snackbar offers Undo; pressing it restores the previous status, also after a reload.

### Open Questions
- none (decided by default, tests prove it)

### Hand-off
→ `/dev feat board-tooltips-animations`
