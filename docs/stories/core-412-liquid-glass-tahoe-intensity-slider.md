## Refined User Story: Liquid glass (macOS Tahoe clear) with a transparency slider

**Classification**: feature
**Raw input**: Cards, dialogs, alerts and the toast should look like macOS Tahoe liquid glass (proposal 4), and the account menu gets a glass slider for the transparency intensity, above "Report a problem".

### As a rep or admin, I want glass surfaces whose transparency I can tune so that the app feels like macOS and stays readable on my screen

### Stakeholder Notes
- 👤 User: a personal visual preference, one control in the account menu, remembered on this device.
- 🏢 Client: no tenant impact; tokens stay theme-driven, so white-label palettes follow.
- 🩺 Patient: no downstream patient effect.
- 🚀 NeoCRM/Platform: one shared material token set, reusable by every tenant.
- ⚖️ Compliance: no early flags (the preference lives in localStorage, no personal data).

### Medical-Industry Trend Check
- n/a — internal visual change

### Acceptance Criteria
- [ ] AC1: a signed-in user opens the account menu and sees a glass "Transparency" slider directly above "Report a problem".
- [ ] AC2: moving the slider changes the glass transparency of cards, dialogs and the toast at once, and the value is still there after a reload.
- [ ] AC3: at the most transparent setting, text on glass stays WCAG AA (4.5:1) in light and dark.
- [ ] AC4: notification toasts use the glass material (backdrop blur, rim, sheen), not a flat fill.
- [ ] AC5: dialog cards use the Tahoe glass material.

### Open Questions
- none (default 60%, range 0-100, per device; decided by default)

### Hand-off
→ `/dev feat liquid-glass-tahoe`
