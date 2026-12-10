## Refined User Story: Lists keep my filters after a page reload

**Classification**: bug fix. A list could mount before the signed-in user was known, fetch with default filters, and only then restore the saved filters into the toolbar, so the rows ignored the filter chips shown.
**Raw input**: "views such as Users do not remember the chosen filters; check all pages for filters and pagination; use the shared components for tables" (Łukasz, 2026-12-10, CORE-436)

### As a signed-in user, I want a list to show the rows that match my remembered filters, sort and page size right after I reload the page, so that I never see an unfiltered list under filter chips that say otherwise.

### Audit result (2026-12-10)
- Every list view (Users, Patients, Leads, HCP, HCO, Territories, Sleep studies, Treatment plans, Presentations, organization practitioners) goes through `AppEntityList` / `useEntityList`, which already stores filters, sort and rows per page per user (CORE-45). The page number is deliberately not stored.
- Work Board keeps filters in the URL, Resources and Calendar have their own persisted state; Documents, Issues and My Reports have no filters.
- No list uses a hand-rolled table. The two remaining `<table>` elements are static detail grids (history diff, checklist result), not lists.

### Acceptance Criteria
- [ ] AC1: when the user becomes known after a list has mounted, the list refetches with their saved filters, sort and rows per page (`useEntityList.restore.spec.ts`).

### Stakeholder Notes
- 👤 User: removes a confusing mismatch. 🏢 Client / 🩺 Patient / ⚖️ Compliance: no effect. 🚀 Platform: one shared composable, so every list is fixed at once.
