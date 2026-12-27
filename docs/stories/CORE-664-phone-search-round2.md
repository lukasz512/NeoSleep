## Refined User Story: Phone search, round 2

**Classification**: UI only (global search palette, phone width). No API, data, tenant or compliance change. Desktop is unchanged.
**Users**: every signed-in staff role.
**Design**: decisions D1 (best match stays at the thumb, group header above its rows) and D2 (recent searches and type chips) from artifact N9JdLvSKWtP8dLbkTLVk5J.

### Acceptance Criteria
- [ ] AC1: at rest the phone field is one neutral grey border with no glow; the colour ring and glow show only while results load, and fade out after.
- [ ] AC2: each result group has a header with its count right above its rows, and the header sticks while the list scrolls.
- [ ] AC3: with an empty box the last 5 searches are listed (stored on this device, per user); tapping one fills the field.
- [ ] AC4: with results in two or more groups, type chips (Patients, Doctors, Clinics) sit above the field; tapping one shows only that group, tapping it again shows all.
- [ ] AC5: the typed text is highlighted inside the result names.
- [ ] AC7: the Ask AI frame keeps clear space to the card edge, and dragging the sheet down fades it out smoothly instead of cutting it.
- [ ] AC8: on the phone, while the Ask AI answer is loading, the Ask AI panel glows with the same turning ring as the search field, and goes calm when the answer arrives.
- [ ] AC6: on desktop none of this appears.

### Out of scope
- A Visits result group (visits are not a search source), new search sources, desktop changes.
