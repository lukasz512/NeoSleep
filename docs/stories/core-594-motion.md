# CORE-594: short entry animation, skipped on a quick reload

Decision round core-584-r1, P23-P25 (docs/foundation/core-584-phone-task-flow.md). The boot entry played about 2.5 s
every time, also on a refresh a minute later.

## Acceptance criteria

- AC1: Every boot-splash intro animation (background reveal, orbs, logo fade-in) finishes in under one second and the fade-out is 0.3 s.
- AC2: A reload within five minutes of the previous boot skips the entry animation: the splash lifts at once and leaves in 0.12 s; a later start plays it.
- AC3: With reduced motion the intro animations are off.

## Notes

- P24 (code animations, video only for large scenes): the splash and transitions are CSS only already; nothing to change.
- P25 (skeletons for short loads): `AppLoadingState` / `AppSkeletonLines` (CORE-566) already show a skeleton after 200 ms and never a full-page spinner.
- The previous boot time is `app-last-boot` in localStorage, written by the inline splash script.
