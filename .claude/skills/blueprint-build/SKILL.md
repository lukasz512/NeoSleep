---
name: blueprint-build
description: Builds a whole app (all screens, shell, data, motion) from a clickable prototype in ONE thread and ONE PR. Use when Łukasz says "build the app from this artifact/prototype".
---

# Blueprint build

Rule (Łukasz, 2026-12-29): a prototype is built whole, in one thread, as one PR with commits per stage. Not style first and screens later.

## 1. Manifest first (the shell contract)
Create `docs/blueprints/<app>/manifest.json` from the prototype: every screen (id, title, route, status), plus the shell list. Status: `built` (real data), `sample` (ships now with marked sample data), `later` (parked, with a written reason), `todo`. A spec like `apps/pwa/src/patient/blueprint.spec.ts` fails while any screen is `todo` or a built screen has no route.

## 2. The shell is never optional
Every app layout ships with: app bar (logo + avatar), tab bar from config, background, glass cards, safe areas, reduced motion, i18n en/pl/mx, and the splash logo handled (an app bar to land it in, or fade it out). The spec checks the layout contains these. Copy the nearest sibling layout (`PatientLayout.vue`), never start blank.

## 3. Stages, one PR
Stage 1 shell + manifest; stage 2 screens (parallel agents, each owns its own new files; shared files — router, i18n, API client — are merged by the lead); stage 3 data and e2e; stage 4 polish and screenshots. CI green per stage. One ticket, one live Artifact.

## 4. Screens without a backend
Ship at once with sample data that is visibly marked (a "Demo" chip) and listed in the manifest as `sample`; a test lists them.

## 5. Checks before handover
Screenshots of EVERY screen from the manifest next to the prototype (`design-panel`), the story ACs tagged `@<TICKET> ACn`, `/ux` review, then `/ship-artifact`.
Built on: `view-designer`, `ios-glass-design`, `motion-wow`, `design-panel`, `ship-artifact`.
