## Refined User Story: The bell reads by day and moves smoothly

**Classification**: UI change (notification center only; no API, no migration, no new stored data). Design proposal and variants: Artifact linked on NEO-322.
**Users**: every staff role with the bell. No PHI change.

### Acceptance Criteria
- [ ] AC1: the list is split by calendar day: Today, Yesterday, then one section per older day headed by its date; a day with no notification has no heading.
- [ ] AC2: every row's time sits in its own column, shown in full (clock time under a day heading), never clipped by the card's right edge.
- [ ] AC3: the day headings are translucent on the glass, not an opaque white strip.
- [ ] AC4: when the last notification of a day leaves the list, its heading leaves at the same moment; the "all caught up" state appears only after both are gone.
- [ ] AC5: "Mark all as read" in Unread removes every row and heading together, then shows the empty state; in All the rows lose their unread look one after another.
- [ ] AC6: switching All / Unread, a new notification arriving, and the empty / loading / error states animate (rows grow and fade in, leave by collapsing) instead of jumping; reduced motion turns it off.

### Out of scope
- A user setting for reduced motion (NEO-325).
