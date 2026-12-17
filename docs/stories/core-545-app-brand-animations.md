## Refined User Story: Brand animations in the app

**Classification**: visual polish, no data or behaviour change.
**Raw input**: decision form video-next-r1, D3 "all three" (Łukasz, 2026-12-17), then "make the films and add them into the app".

### As a user of the app I want loading, empty and success moments to move in one brand style so that the app feels alive and consistent.

### Decisions
- Code animations (SVG/CSS), not video files: lighter, themeable, safe for every tenant (theme colors, no logo).
- With "reduce motion" on, every mark stays still.

### Acceptance criteria
- AC1 Every loading spinner shows the two-arc ring, turning.
- AC2 An empty list, or a search with no results, shows its icon inside a turning ring.
- AC3 A success toast after saving pops its check with a ripple.
- AC4 With reduced motion none of the three animates.
