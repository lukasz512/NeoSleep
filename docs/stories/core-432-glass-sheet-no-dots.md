## Refined User Story: Main sheet as liquid glass, no backdrop dots

**Classification**: UI polish (CSS tokens only, no data, no API).
**Raw input**: "Under the panel there are weird dots I never wanted. I need the main card to be liquid glass too." (Łukasz, 2026-12-09, CORE-432)

### As a rep, I want the main content card to be liquid glass and the desk behind it free of stray coloured dots, so the app looks like one calm Tahoe-style surface.

### Context
CORE-420 added `--glass-backdrop`: four hard-edged radial circles painted on the whole app so the dialog blur had something to refract. They show under the sheet corners as dots. The sheet itself (`.layout-main__inner`) stays a solid surface. This reverses the "solid sheet on a plain desk" choice of CORE-428 (unmerged).

### Decisions
1. The desk keeps a colour, as three soft edgeless washes that fade to transparent (no circles, no px stops), so glass still has something to blur.
2. The sheet uses the existing `--glass-sheen`, `--glass-surface`, `--glass-blur`, `--glass-rim`, `--glass-shadow` tokens, so the account-menu Transparency slider drives it.
3. The page-transition group paints the same glass so a navigation does not flash a solid sheet.

### Acceptance Criteria
- [ ] AC1: No hard-edged disc renders behind the app in light or dark.
- [ ] AC2: The main content sheet is translucent glass (surface, blur, rim), also during a page change.
