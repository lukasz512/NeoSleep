## Refined User Story: The bell stops asking for action that is already settled

**Classification**: UI + API change (notification center, read path only; no migration, no new stored data).
**Users**: every staff role that receives appointment events (doctor, whoever booked, admin, manager). PHI unchanged: the live visit state is joined at read time and never stored or pushed.

### Acceptance Criteria
- [ ] AC1: an "unconfirmed" or "can't attend" row whose visit is still open keeps its Call / Find new time buttons under Needs action.
- [ ] AC2: once the patient confirmed, the visit was moved, cancelled or has passed, the row has no buttons, leaves Needs action and says why ("Patient confirmed", "Moved to a new time", "Visit cancelled", "Visit has passed").
- [ ] AC3: the row's buttons sit inside the row's own surface (one hover/focus area with the text) and the visit date is on its own line, so nothing overlaps.
- [ ] AC4: a bounced-email notification shows its own icon and short title in the bell, in en, pl and mx.
- [ ] AC5: when the rows arrive after the card opened, the card unfolds smoothly to its new height instead of jumping from the small "Loading" box.

### Out of scope
- Paging beyond 30 rows, per-type mute settings, snooze (listed in the Artifact as next steps).
