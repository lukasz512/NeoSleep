---
name: motion-wow
description: Motion and 'wow moment' design for the patient app. Spring physics, choreography, one-lively-element rule, data-reveal animations, hero moments per screen, reduced-motion. Use when adding or reviewing animation in a prototype or the PWA.
argument-hint: "[screen to animate]"
---

# Motion and wow moments

> **Focus**: $ARGUMENTS

Motion explains cause and effect; it is never wallpaper. The product test: *would the screen feel dead without it, or noisy with it?*

## Rules

1. **One lively thing per list.** Repeated cards do not all animate the same way at once. Stagger entrances (40–60ms), let only the focal item idle-animate. Ambient motion is slow (8–14s loops) and under 15% opacity.
2. **Physics, not easing.** Springs for movement (stiffness ~300, damping ~28; use CSS `linear()` approximations), ease-out for fades. Exit is faster than enter (about 60%) and leaves in the direction it was dismissed.
3. **Data reveals itself.** Rings sweep around the circle, bars grow from the baseline with a stagger, numbers count up (600–900ms, tabular), lines draw with `stroke-dashoffset`. Changing a selection morphs the chart, it does not swap it.
4. **Direct manipulation.** Scrub, drag, hold-to-confirm with a progress ring, pull-to-refresh, swipe to dismiss with rubber-band. Every touch gets feedback within 100ms (scale .97 + light haptic where native).
5. **One wow moment per screen**, tied to meaning: Progreso: the night ring sweeps and a moon/sun settles in; Avisos: the top card lifts with a parallax photo; Mi camino: a glass medallion travels along the stage line and a star lands with a glint; completion: confetti-free, a soft light bloom.
6. **Choreography across screens**: shared-element transitions (card to detail), tab thumb that slides, content that exits before the next enters.
7. **Performance**: animate `transform`/`opacity` only (plus SVG dash), `will-change` sparingly, no layout thrash, 60fps on an iPhone SE-class device.
8. **Reduced motion**: replace movement with cross-fades, keep information (counts jump to final value).
9. **Sound and haptics are opt-in** and never at night by default.

## Checklist before publishing

- Which one element is alive on this screen?
- Does every animation answer "what just happened?"
- Do enter and exit both exist?
- Does it still make sense with `prefers-reduced-motion`?
