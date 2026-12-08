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
- [ ] AC1: the app backdrop is one soft glow with no hard edge, white in dark and teal in light.
- [ ] AC2: the filter button beside the list search is solid, not glass.
- [ ] AC3: the edit dialog uses at least 82% surface, in light and dark.

### Open Questions
- Which view's card is "the biggest" and should drop to 30%: not settled, glow sits at page centre for now.

### Hand-off
→ `/ship-artifact`
