## Refined User Story: Spotlight search rows show who the person is at a glance

**Classification**: UI + API change (global search, Cmd+K palette).
**Users**: every signed-in staff role (rep, KAM, MSL, manager, admin, doctor). No new data source; no tenant or compliance change (same scope as the list endpoints, term never stored).

### Acceptance Criteria
- [ ] AC1: a patient row shows gender and age ("K · 54") for every role, with the full date of birth never sent and no diagnosis code for non-doctors.
- [ ] AC2: a doctor additionally sees the diagnosis code on their own patients' rows.
- [ ] AC3: a patient row on desktop shows a documents badge (done/total of the delivered documents); on a phone the trailing meta is hidden and the row stays one line, at least 44 px high.
- [ ] AC4: a doctor (HCP) row shows specialty and institution.
- [ ] AC5: a "Resources" group lists library items whose title matches the term (diacritic-insensitive, max 3) and opens the Resources page; the term never leaves the browser for it.
- [ ] AC6: the empty search box shows the 5 most recently opened records and the quick actions (new patient, book appointment), config-driven with i18n labels.
- [ ] AC7: the audit log keeps per-group counts only, never the term or a name.

### Out of scope
- Searching documents' contents and visits (later round).
