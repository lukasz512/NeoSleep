---
name: ios-glass-design
description: Visual system for iPhone-first consumer screens (patient app) in the iOS 26 Liquid Glass era. Glass layers, restrained colour, type scale, sizes, layout rhythm that avoids full-width monotony. Use when designing or restyling any patient-facing screen or prototype.
argument-hint: "[screen or prototype to design/restyle]"
---

# iOS glass design (patient app)

> **Focus**: $ARGUMENTS. Read `docs/clinical/protocolo-atencion/README.md` before touching clinical content. English only in code and notes.

The patient uses an iPhone, at night, often anxious. The look is calm, premium and current, never "90s" (saturated flat blocks, heavy outlines, gradient buttons, rainbow icon tiles).

## Rules (check every screen against them)

1. **Colour is a signal, not decoration.** One brand accent (teal) plus one warm accent for "needs you". Everything else is neutral glass or photo. Never more than 2 saturated hues in one viewport. Yes/No answers: neutral glass, the chosen one gets the accent fill. No green/orange pairs, no per-category rainbow tiles.
2. **Glass is layered, not a single blur.** Three levels: *ambient* (sky behind, slow), *panel* (`backdrop-filter: blur(24px) saturate(1.6)`, fill `rgba(255,255,255,.14–.28)` light / `rgba(20,30,40,.35–.5)` dark, 1px inner edge `rgba(255,255,255,.5)` fading to `.08` at the bottom, soft shadow `0 20px 40px -24px rgba(0,0,0,.35)`), *controls floating on top* (pills, round buttons: more blur, brighter edge, tiny specular highlight along the top). Nested glass needs less opacity than its parent or it turns muddy.
3. **Break the 100% width.** At most one full-width element per viewport. The rest: centered hero (ring, orb, number) with room around it, floating pills hugging their content, 2-up asymmetric grids (2:1), horizontally scrolling rails that bleed off the edge, overlapping cards with a small negative margin. A primary button hugs its label (min 168px, max 320px) and is centered.
4. **Hero per screen.** Each screen has one centered focal object (donut, orb, stage medallion, photo) and everything else supports it. If you can't name the hero, the screen is a list: restructure.
5. **Photos beat illustration** for people and places (see `design-photos`). Photos sit under a gradient scrim and glass, never bare.
6. **Type**: SF-like system stack, 34/28/22/17/15/13 scale, weights 600 for titles and 500 for body, tabular numbers for readings, no ALL-CAPS paragraphs. Big numbers are light (300) and huge (56–72px) in heroes.
7. **Controls**: min 44px target; segmented controls and tab bars are floating glass capsules with a moving thumb; icons are 1.6px line SF-style, one weight everywhere, no filled coloured circles behind them unless they are the state.
8. **Depth cues**: parallax on scroll (hero moves 0.6×), shadows grow when lifted, sheets use a grabber and spring.
9. **Dark is the hero theme.** Design night first (the app is used in bed), then derive day.
10. **Respect reduced motion and contrast** (4.5:1 text on glass: add a scrim, never rely on blur alone).

## Anti-patterns that read as 90s

Saturated full-bleed fills, gradient CTA buttons, drop shadows with hard offsets, 3+ accent colours, emoji as icons, every card identical, every card 100% wide, borders instead of light edges.

## Output

For a design task: list the hero per screen, the glass level of each element, and the one full-width element, then implement. For a review: report violations by rule number.

## Paste-ready glass tokens (from the 2026-12-18 review)

- Panel light: `background:linear-gradient(145deg,rgba(255,255,255,.62),rgba(255,255,255,.28)); backdrop-filter:blur(28px) saturate(180%); border:.5px solid rgba(255,255,255,.55); border-radius:28px; box-shadow:inset 0 1px 0 rgba(255,255,255,.8),inset 0 -1px 0 rgba(255,255,255,.12),0 1px 2px rgba(20,30,60,.06),0 18px 40px -12px rgba(30,40,90,.22)`.
- Panel dark: `background:linear-gradient(145deg,rgba(255,255,255,.12),rgba(255,255,255,.04)); border-color:rgba(255,255,255,.14); box-shadow:inset 0 1px 0 rgba(255,255,255,.22),0 20px 44px -14px rgba(0,0,0,.6)`.
- Glass needs something behind it: 2-3 blurred colour orbs drifting slowly (24s), otherwise blur shows nothing.
- Segmented control: floating capsule, `width:fit-content`, centered, thumb `rgba(255,255,255,.9)` with spring `cubic-bezier(.3,1.4,.5,1)`.
- Yes/No: neutral glass, 72px high, 24px radius, selected = accent ring + accent check, unselected fades to .5.
- Step bubbles: glass 44px, done = accent ring + check, current = slow ping.
- Semantic colours (good/warn) only as an 8px dot or 1px ring, never as fills.
