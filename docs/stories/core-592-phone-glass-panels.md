# CORE-592: Glass panels on every phone screen that missed them

Decision round core-584-r1 (P14), see docs/foundation/core-584-phone-task-flow.md. Elevated cards and dialogs already
use the liquid-glass tokens; bordered panels with their own solid surface did not (dashboard cards, status rows,
page sections), so some phone screens looked flat next to their siblings.

## Acceptance criteria

- AC1: Every bordered, rounded panel outside a VCard (dashboard cards, status rows, page sections, reconciliation card)
  takes the shared `pwa-glass-panel` class and the same glass tokens as cards; a new panel with a solid surface fails a guard spec.
- AC2: At phone width the dashboard cards render with the glass blur and edge (real browser).
- AC3: The label contrast on the glass keeps passing AA (glassTokens.spec.ts is unchanged and green).

## Notes

- Dense draggable lists (work board cards, issue counter tiles) stay solid on purpose: many blurred layers cost scrolling.
