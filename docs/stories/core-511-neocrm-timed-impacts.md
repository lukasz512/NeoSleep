## Refined User Story: neoCRM parcel with timed impacts and special effects

**Classification**: feature (visual and interaction change on the neoCRM page, `clients/ajm/corporativo`)
**Ticket**: CORE-511 (follows CORE-215)
**Decisions**: form `neocrm-motion-r1`, all five answered "more": D1 hybrid, D2 sound toggle plus vibration, D3 cinematic on three hits, D4 full route with lighter effects, D5 scroll plus a play button.

### As a prospective client reading the neoCRM page, I want the parcel's story to keep moving and its big moments to be readable, so that the page feels alive and I see every step

### Acceptance criteria
- AC1: The stamp press and the kick play on a clock: the stamp takes about 1.2 s and the kick about 0.8 s, whether the reader scrolls fast or slowly. Scroll only starts them.
- AC2: No stretch of the story longer than 0.04 has neither an event nor continuous motion (today 0.21-0.27, 0.44-0.48 and the run after sealing are empty).
- AC3: Stamp, kick and landing carry shake, hit-stop and confetti. Hit-stop lasts at most 120 ms. Other events get only subtle effects.
- AC4: Sound is off at the start, a toggle turns it on, and a phone vibrates briefly on the three hits.
- AC5: Under 700 px the parcel follows the full route with the same events, fewer particles and no shake.
- AC6: A "play" button runs the whole journey automatically and ends on the demo button.
- AC7: With reduced motion the page gets none of the new effects, the play button and the sound toggle included.

### Defaults decided without asking (test proves it)
- Reduced motion keeps nothing moving: `LivePaper.spec` reduced motion test.
- Hit-stop never exceeds 120 ms: `paper.spec`.
- Impact duration does not depend on scroll speed: `trail.spec`.
- Every story gap has a beat: `trail.spec`.

### Plan (in order)
1. `trail.ts`: a `beats` table covering the gaps, and `timedBeat()` that returns progress from a start time and a duration. Tests for AC1 and AC2.
2. `paper.ts` + `parcel3d.ts`: the stamp and kick read the beat clock instead of `st`; scroll sets the trigger. Hit-stop and shake in the frame loop.
3. New micro-events for the gaps (parcel tilts toward the fan, a balloon passes, tape pull, wind gusts), plus continuous motion between events.
4. `fx.ts`: confetti and sound (small synthesised tones, no files), the toggle and `navigator.vibrate`.
5. Phone route: a separate lane and event set under 700 px with the lighter effects.
6. The play button: a script that drives the beats in order, reusing the same beat clock.
7. Real-browser e2e plus before/after on the board card.
