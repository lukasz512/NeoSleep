## Reverted: brand animations in the app (CORE-545)

**Classification**: visual revert, no data or behavior change.
**Raw input**: Łukasz, 2026-12-17, after PR #711 was merged: he does not like the result, revert it.

### As a user of the app I want loading, empty and success moments to look calm and plain, as before.

### Decisions
- The whole PR #711 is reverted. Later toast work (CORE-541, CORE-550) stays.

### Acceptance criteria
- AC1 An empty list, a search with no results and a success toast show no brand animation.
- AC2 Every loading spinner is the standard progress circle again.
