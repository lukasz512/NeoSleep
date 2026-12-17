## Refined User Story: One motion system for menus, notifications and the mobile menu

**Classification**: feature
**Raw input**: "Fix the enter/exit animation of the context menu, show proposals in an artifact with a live preview and ask questions. Refactor every transition on the platform: notifications, mobile menu and all context menus must move the same way."

### As a user of the rep app, I want every floating surface to open and close the same calm way, so that the app feels like one product.

### Diagnosis (Vuetify 4.2.2, the default VMenu transition)
- The panel is scaled with different X and Y factors from the trigger button, so text is squashed.
- Menu rows stay invisible for about the first 150 ms of a 450 ms fade.
- The wrapper that fades is the parent of the glass list, so the blur can pop in late.
- The account card, notification bell and mobile menu already use the `--menu-*` tokens; context menus do not.

### Stakeholder Notes
- 👤 User: menus are opened many times a day; motion must be short and readable.
- 🏢 Client: perceived product quality; white-label tenants inherit it.
- 🩺 Patient: no downstream patient effect.
- 🚀 NeoCRM/Platform: one token set plus a guard test keeps new screens consistent.
- ⚖️ Compliance: no early flags.

### Medical-Industry Trend Check
n/a (internal UI change).

### Decisions (CORE-541 decision artifact, 2026-12-17)
- Motion style: A, "drop" (soft spring in, quick ease-out leave, uniform scale).
- Row stagger only in big cards (notification bell, mobile menu); a context menu opens as one piece.
- Toasts on a phone come from the top; on desktop they stay bottom right.
- Dialogs and bottom sheets are in scope. Page, list and calendar transitions are CORE-542; the calendar day/week/month switch stays as it is.

### Acceptance Criteria (each one becomes a tagged test)
- [ ] AC1 A user opens a context menu → it grows from its button with uniform scale and its labels are visible from the start.
- [ ] AC2 The user closes it → it leaves faster than it came, toward the same button.
- [ ] AC3 Context menus, mobile menu, toasts and dialogs read their timing from one token set.
- [ ] AC4 With "reduce motion" on → menus and toasts only fade.
- [ ] AC5 A developer adds a menu with its own transition → the build fails.
- [ ] AC6 On a phone a toast comes from the top and a swipe up dismisses it; on desktop it stays bottom right.
- [ ] AC7 A dialog grows from the clicked button and a bottom sheet slides up; both leave faster than they came.
- [ ] AC8 On a phone a toast follows the finger and is swiped away up or to either side; a short drag springs back and never presses a button.
- [ ] AC9 A toast held under a finger does not time out, and then runs for the time it had left.
- [ ] AC10 On a touch screen the buttons in a toast and in the notification card are at least 44 px high and wide enough to hit.

### Open Questions
none

### Hand-off
→ `/dev`
