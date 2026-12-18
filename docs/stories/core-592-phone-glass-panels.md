# CORE-592: Glass panels on every phone screen that misses them

Decision round core-584-r1 (P14), see docs/foundation/core-584-phone-task-flow.md. At 390px the signed-in sheet is glass, but the
dashboard cards (device orders, lab switch, lab sync) and the work board cards were flat opaque boxes next to it.

## Acceptance criteria

- AC1: On a phone, the dashboard cards are glass (blur plus translucent surface), also after a reload.
- AC2: On a phone, the work board cards are glass and an urgent card keeps its red accent edge.
- AC3: A panel that is not a v-card takes the one shared `pwa-glass-panel` class, not its own opaque background (guard).

## Notes

- One class in theme.scss uses the existing --glass-* tokens, so the Transparency slider moves it too.
- The compact "counter" form of the device-order card stays flat on purpose (it is a line above a list).
- The class applies at every width (same as the v-card glass rule), not phone-only; the proof runs at 390px.
