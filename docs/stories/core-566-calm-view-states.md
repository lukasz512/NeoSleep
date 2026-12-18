## Refined User Story: Calm view states (stage 1 of 3)

**Classification**: feature
**Raw input**: Empty views should enter and leave smoothly, always animated; empty and loading states should look the same across the app; every page goes through many states and looks busy, clean that up.

### As a field rep or doctor, I want screens to change state calmly so that the app feels finished and I can keep my eyes on the content

### Stakeholder Notes
- User: daily users of every list and record screen; today they see spinner, skeleton, late toolbar and a hard swap to "no results".
- Client: perceived quality of the white-label product.
- Patient: no downstream patient effect.
- NeoCRM/Platform: one shared state component that stage 2 (character scenes, CORE-567) and stage 3 (error pages, CORE-568) build on.
- Compliance: no early flags.

### Medical-Industry Trend Check
- n/a: internal UI change.

### Acceptance Criteria
- [ ] AC1: A user filters a list down to nothing: the rows fade out and "no results" fades in; clearing the filters does the reverse. No hard swap.
- [ ] AC2: A user opens a list that answers within 200 ms: no skeleton or spinner ever appears.
- [ ] AC3: A user opens a slow list: the skeleton appears after 200 ms and stays at least 400 ms, then is replaced in place with no layout jump.
- [ ] AC4: A user opens a list: title and toolbar are in place from the first frame and do not move when data arrives.
- [ ] AC5: A user returns to an already visited list: rows show at once, without a loading state.
- [ ] AC6: A user opens any full page that is loading (documents, reports, AI chat, issues, work board): a skeleton in one shared style, never a full-page spinner.
- [ ] AC7: Empty, no-results and error states on every screen (including Presentations and small tables) come from the one state component and enter with a single fade, without the icon pop and line-by-line cascade.
- [ ] AC8: A user with reduced motion switched on sees the same states with opacity only.

### Decided by default (test proves it)
- Timings 200 ms delay and 400 ms minimum; motion tokens shared by all transitions.
- Buttons and "load more" keep their spinner.
- Splash handoff and page-transition tuning: verify with a screen recording, change only if a second intermediate screen is visible.

### Out of scope
- Character scenes (CORE-567), error pages (CORE-568), public website and patient links.

### Open Questions
- none for this stage (character variant is asked in the artifact and only affects CORE-567).

### Hand-off
→ `/dev` in a fresh session; start from `AppEntityList.vue`, `AppStateView.vue` (packages/ui), `AppLoadingState.vue`.

## Notes from delivery

- One-line inline empty texts inside cards and tiles are unchanged.
- A list that turns out empty or fails to load drops the search toolbar once the answer arrives (as before for those states).
- Retry on a failed, unfiltered list still shows an empty table while loading (existed before this change).
