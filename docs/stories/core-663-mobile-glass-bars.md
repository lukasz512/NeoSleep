## Refined User Story: CORE-663 Mobile bars as liquid glass

**Classification**: UX, phone layout only (pwa AppLayout, AppEntityList, shared AppShell).
**Raw input**: "On mobile the page header has no white at the sides, the other page shows through, it should be liquid. The bottom menu should be even more liquid, with the content around it blurred higher up." (Łukasz, 2026-12-18)
**Decision D1 (2026-12-18)**: header is always frosted, stronger on scroll.

### As a rep on a phone, I want the header and bottom menu to look like one liquid glass so that scrolling feels soft, not cut.

### Acceptance Criteria
- [ ] AC1: On a phone the page header spans exactly the sheet's width, so the page behind never shows at its sides.
- [ ] AC2: On a phone the page header is tinted glass at rest (a light feathered tint before any scrolling) and has no hard background band or 1 px line.
- [ ] AC3: On a phone, scrolled, the title and filters sit in a floating glass card: centred, rounded, slightly inset from the sheet and wider than the content, nearly solid so rows slide under it.
- [ ] AC4: On a phone the blur behind the bottom nav starts well above the nav (taller than the nav plus its float) and never blocks taps.

### Decided without asking (test proves it)
- Header corners follow the sheet radius at rest; no backdrop-filter on the header: Chromium does not blur rows behind it inside the sheet (verified by screenshot), so the tint carries legibility.
