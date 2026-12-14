## Refined User Story: Every filter and page size is remembered

**Classification**: bug fix. The calendar remembered nothing, and a list could show stale rows after a reload.
**Raw input**: "The calendar still does not remember; Patients items on page does not either. Check all filters, they must all be remembered." (Łukasz, 2026-12-14, CORE-492)

### As a signed-in user, I want every list and the calendar to come back the way I left them (filters, rows per page, calendar view), so that I do not set them again on each visit.

### Audit result (2026-12-14)
- All 10 lists go through `AppEntityList`, which saves filters, sort and rows per page per user. Checked live on pwa-dev: Patients "Rows" survives a reload.
- Not remembered before this change: the calendar's view (day / week / month) and its ticked kinds (appointments / encounters).
- A slower, older list response could overwrite the newest one; fixed in `useEntityList`.
- Already remembered elsewhere: Resources status filter and layout, calendar pinned day list. Work Board keeps its filters in the URL.

### Acceptance Criteria
- [ ] AC1: a slow earlier list answer never replaces the newer one (`useEntityList.stale.spec.ts`).
- [ ] AC2: the calendar opens on the view the user last picked (`CalendarView.remember.spec.ts`).
- [ ] AC3: the calendar opens with the same kinds ticked as the user left (`CalendarView.remember.spec.ts`).

### Stakeholder Notes
- 👤 User: fewer repeated clicks. 🏢 Client / 🩺 Patient / ⚖️ Compliance: no effect (UI preferences only, stored on the device). 🚀 Platform: reuses `@neo/prefs`.
