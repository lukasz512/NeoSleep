---
name: design-panel
description: Runs a design critique panel before any prototype or UI is published: iOS/HIG designer, motion designer, clinical/legal reviewer and the patient's voice, each scored against our skills. Use before publishing a design iteration or when the owner says it is not good enough yet.
argument-hint: "[prototype path or screenshots]"
---

# Design panel

> **Focus**: $ARGUMENTS

Run this after screenshots exist and before publishing. Each reviewer sees the screenshots and returns at most 5 concrete fixes with values. Spawn them as read-only subagents (Sonnet, in parallel), give each its skill to read, never your own conclusion.

| Seat | Reads | Asks |
|---|---|---|
| iOS designer | `ios-glass-design`, `ux` | Does it look like a current iPhone app? Colour count, glass levels, full-width elements, heroes |
| Motion designer | `motion-wow` | One lively element? Data reveals? Enter and exit? Reduced motion |
| Patient at 11pm | `ux`, `medical-design-rules.md` | Calm, clear next step, no jargon, no alarm |
| Clinical and legal | clinical protocol, `perspective legal` | No diagnosis claims, consent wording, LFPDPPP, AI only from sources |
| Photo editor | `design-photos` | Real photos, licence recorded, text legible over scrims |

## Process

1. Capture screenshots of every changed screen (light and night).
2. Run the seats in parallel; merge duplicates; rank by impact.
3. Apply the top fixes, re-capture, publish.
4. Put the unresolved disagreements in the Artifact, not in chat.

## Scorecard (put in the handover)

Hero named per screen, accent colours per viewport (≤2), full-width elements per viewport (≤1), lively elements per list (1), photo credits recorded, reduced motion handled.
