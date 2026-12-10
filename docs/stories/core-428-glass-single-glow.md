## Refined User Story: one soft glow, solid buttons, light edit dialog

**Classification**: bug
**Raw input**: the four hard orbs from CORE-420 look wrong; buttons pick up the glass transparency; the edit dialog is grey. Decision glass-orbs-r1 D1: one dot under the biggest card.

### As a rep or admin, I want only cards to be glass, with one soft light behind them, so that the app looks clean and the edit dialog stays bright

### Stakeholder Notes
- 👤 User: owner picked option "one dot" (white in dark, teal in light).
- 🏢 Client: no tenant effect; `--glass-backdrop` stays a token.
- 🩺 Patient: none.
- 🚀 NeoCRM/Platform: `--glass-dialog-surface` is a new token.
- ⚖️ Compliance: no flags.

### Medical-Industry Trend Check
- n/a — internal visual change

### Acceptance Criteria
- [ ] AC2: the filter button beside the list search is solid, not glass.
- [ ] AC3: the edit dialog uses at least 82% surface, in light and dark.
- [ ] AC5: the page header frosts the content that scrolls under it, like an iOS bar.

- AC1 (plain desk) and AC4 (solid sheet with an edge ring) were reversed by CORE-432 on the owner's decision (2026-12-09: glass sheet plus soft wash, no dots); see docs/stories/core-432-glass-sheet-no-dots.md.

### Open Questions
- None: the "biggest card" is the content sheet (`.layout-main__inner`); small cards keep their slider-driven surface.

### Hand-off
→ `/ship-artifact`
