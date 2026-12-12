## Refined User Story: Sticky headers do not cut a band out of the glass sheet

**Classification**: UI polish (CSS only, no data, no API).
**Raw input**: "Because of the glass everywhere, table headers and the card titles at the top of modules stand out as lighter bands." (Łukasz, 2026-12-10, CORE-444)

### As a rep, I want table headers and record toolbars to sit on the glass sheet without their own fill, so no lighter strip is cut out of it.

### Context
The sheet (`.layout-main__inner`) is translucent glass since CORE-432. The sticky list-table header row (`--pwa-sheet`) and the record toolbar background were still opaque surface colour, so they showed as a lighter band. The page title row was already fixed by NEO-311.

### Decisions
1. The list table header cells have no fill. Rows scrolling under them show through (accepted over a visible band).
2. The record toolbar background is clear at rest and fades in with `--rh-rule` once the record header has docked.

### Acceptance Criteria
- [ ] AC1: A list table's header cells have a transparent background on the glass sheet.
- [ ] AC2: The record toolbar background is clear at rest and only gains a surface as the header docks.
