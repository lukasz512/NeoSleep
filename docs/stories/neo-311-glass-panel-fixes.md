## Refined User Story: NEO-311 Glass fixes on the Panel

**Classification**: UI polish (CSS only, no data, no API).
**Raw input**: "Transparency at 0 should be fully solid; colour blobs show outside the cards on the right and bottom; a bar appears next to the Panel title; Panel cards should be liquid glass." (Łukasz, 2026-12-10)

### As a doctor, I want the glass to stay inside the main sheet and go fully solid at Transparency 0, so the Panel looks clean and the slider does what it says.

### Context
CORE-432 painted the colour washes on the whole app, so they show around the sheet (right and bottom). The page header's own blur over the sheet's blur painted a full-width band behind the title.

### Decisions
1. The desk is plain; the washes move inside the sheet (`.layout-main__inner::before`) and fade with `--glass-t`.
2. `--glass-alpha-max` is 100, so slider 0 is fully opaque; the Panel's own aurora also follows the slider.
3. The page header has no backdrop-filter.

### Acceptance Criteria
- [ ] AC1: The page header paints no blur band.
- [ ] AC2: The desk behind the app is plain, the washes sit inside the sheet, and Transparency 0 is solid.
