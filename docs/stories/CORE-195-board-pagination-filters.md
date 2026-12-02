## Refined User Story: Work board pagination, filters and cleanup (CORE-195)

**Classification**: improvement (changed list API, new archive state, toolbar filter; no new product surface)
**Raw input**: "Pagination is a must. I also want filters, because the board shows every ticket, closed ones too. We have to clean up the board."

### As a platform admin, I want the board to load only the tickets I am working with, page through closed ones, and filter by team, label, assignee and text, so that the board stays fast and readable as tickets pile up.

### Stakeholder Notes
- 👤 User: platform admins and the agents (CLI, session tokens, nightly worker). Today `GET /platform/work/items` returns every ticket ever created, and closed ones fill the Done column.
- 🏢 Client: none, the board is platform-internal.
- 🩺 Patient: no effect.
- 🚀 NeoCRM/Platform: shared by every team key. CLI calls that pass `status=` keep working unchanged.
- ⚖️ Compliance: no flags. Archiving keeps rows and their event trail (nothing is deleted).

### Decisions (taken here, tests settle them)
- D1 Closed = `done`, `canceled`. A list without `status=` hides them unless `closed=1`. An explicit `status=done` returns them.
- D2 Paging is keyset (opaque `cursor`) and per status: `limit` caps each status; `cursor` is allowed with exactly one status. Response: `{ items, next_cursor, counts }`, `counts` = tickets per status for the filter, ignoring `limit`/`cursor`.
- D3 Cleanup = archive, not delete: `archived_at` on `platform.work_item`. Archived tickets are hidden from lists and counts (still readable by key). The migration archives tickets closed more than 30 days ago; `POST /platform/work/archive { days }` (human platform staff only) repeats it.
- D4 Filters on the list: `team`, `label` (comma list, all must match, case-insensitive), `assignee`, `q` (key or title substring).

### Acceptance Criteria
- [ ] AC1: Without `status`, the list omits done and canceled tickets; `closed=1` or an explicit `status=done` includes them.
- [ ] AC2: `limit=n` returns at most n tickets per status and a `next_cursor`; following it returns the next page with no repeats and no gaps; the last page has `next_cursor: null`.
- [ ] AC3: `counts` reports the number of tickets per status for the current filters, regardless of `limit`.
- [ ] AC4: `label`, `assignee` and `q` narrow the list server-side (label match is case-insensitive and requires all labels).
- [ ] AC5: Archived tickets never appear in lists or counts, but `GET /items/<KEY>` still returns them.
- [ ] AC6: `POST /platform/work/archive { days: 30 }` archives done/canceled tickets whose last status change is older than that, and returns how many; it refuses agent and session-token callers and a non-positive `days`.
- [ ] AC7: The board opens without a Done or Canceled column load; "Show closed" in the view menu loads the Done column first page (25) and a "Show more" button pages further, with the count from `counts`.
- [ ] AC8: The toolbar has an assignee filter; team, labels, assignee and text are sent to the server and the board refetches when they change (search debounced).
- [ ] AC9: Real backend: with 30 seeded closed tickets the board shows no closed column, "Show closed" shows 25 and "Show more" the remaining 5.
