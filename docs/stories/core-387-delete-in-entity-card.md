## Refined User Story: Monochrome menu icons; delete only inside the entity card (CORE-387)

**Classification**: feature
**Raw input**: "Delete only in the entity card, for admin and manager. Audit the app: one modal, one function, well hoisted. Menu icons monochrome, red only for delete."

### As an admin or manager, I want Delete to live only in the opened record, with one confirmation everywhere, so that a record is never removed by a mis-tap in a list.

### Stakeholder Notes
- 👤 User: list and tile menus offer edit-type actions only; Delete is in the record's own menu, labelled and red.
- 🏢 Client: fewer accidental deletions; managers can delete as admins do.
- 🩺 Patient: no downstream effect.
- 🚀 NeoCRM/Platform: one `useEntityDelete` + `EntityDeleteDialog` replace five copies. Territories keep their list-menu Delete (no detail view exists).
- ⚖️ Compliance: no early flags.

### Acceptance Criteria (testable)
- [ ] AC1: No list or tile menu has a Delete item, except the Territories list.
- [ ] AC2: Every entity card (HCO, HCP, patient, lead, user) deletes through the shared EntityDeleteDialog and useEntityDelete (static guard).
- [ ] AC3: Menu icons take the item's text colour in light and dark; only a destructive item's icon is red.
- [ ] AC4: A manager can delete a record through the API (same rule as admin).

### Open Questions
- none

### Hand-off
→ `/dev feat core-387`
