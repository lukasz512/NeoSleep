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
- [ ] AC1: no glow or orbs: the desk behind the app is one plain colour (owner 2026-12-08: no orbs, just liquid glass).
- [ ] AC2: the filter button beside the list search is solid, not glass.
- [ ] AC3: the edit dialog uses at least 82% surface, in light and dark.
- [ ] AC4: the biggest card, the content sheet every page sits on, is iOS 26 style glass: a specular edge ring brightest at the corners, a top highlight, a hairline and a deep soft shadow; no blur on the sheet itself (over a plain desk it blurs nothing and leaves ghosts).
- [ ] AC5: the page header frosts the content that scrolls under it, like an iOS bar.

### Open Questions
- None: the "biggest card" is the content sheet (`.layout-main__inner`); small cards keep their slider-driven surface.

### Hand-off
→ `/ship-artifact`
