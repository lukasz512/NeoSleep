# Video, animation and 3D stack (CORE-538)

Decisions (2026-12-15, Łukasz): decision form `video-engines-r1`, all five on the recommended option.

| Need | Tool | Where |
|---|---|---|
| Video from code (intros, ads, product clips) | Remotion 4 | `packages/video` (`pnpm --filter @neo/video render:intro`) |
| Interactive animation states in the PWA | Rive | not built yet |
| Icon animation | Lottie (dotLottie) | not built yet |
| Entrances, slide transitions, UI motion | `motion` (already in `@neo/ui`) | existing |
| 3D | Hybrid: video on phones, three.js on desktop with a static image fallback | not built yet |
| 3D rendering (photoreal) | Blender, driven by `mcp-for-blender` (successor of `ahujasid/blender-mcp`) | install on the first 3D scene |

## Licence
Remotion is free for individuals and organisations of up to 3 people (contractors and founders count). Today the team is one person, so no spend. At the 4th person a Company License is needed (per-render pricing, USD 100/month minimum). Source: remotion.dev/docs/license/pricing.

## Setup notes
- Pinned versions: `remotion`, `@remotion/cli` 4.0.550 and `zod` 4.6.7 (Remotion requires this exact zod). Do not bump one without the others.
- Rendering needs headless Chrome; the first render downloads it into `packages/video/node_modules/.remotion` (about 140 MB).
- Agent skills: `remotion-dev/skills`, installed into `.claude/skills/remotion-*`.

## Audit: where animation or video fits
1. `AppSpinner.vue`: brand-mark loader (CSS first, Lottie if it must draw on).
2. `AppStateView.vue` and `AppEmptyState.vue`: Lottie per state (empty, error, success).
3. Boot splash and flying logo: Rive state machine, keep the CSS fallback.
4. `apps/web` `HomeHero.vue`: a Remotion-rendered looping mp4/webm with poster.
5. `apps/web` `JulioHero3D.vue` (578 lines of CSS 3D): candidate for a rendered clip.
6. Presenter slide transitions: `motion`.
7. `clients/ajm/corporativo` hero loop (1.9 MB mp4): re-encode to a smaller webm.
8. Docs GIFs (1.3 to 2.4 MB each): convert to mp4/webm with ffmpeg.
9. `apps/web/package.json` lists `three` but nothing imports it: remove or use.
