---
name: view-designer
description: Designs patient-app views (iPhone-first) from a one-paragraph brief: picks the hero, applies the glass kit, adds motion and optional 3D, screenshots in WebKit, runs the design panel. Use for any new or redone patient screen (NEO-333).
---

# View designer (patient app, iPhone first)

Load `ios-glass-design`, `motion-wow`, `design-photos` and `design-panel` first; this skill is the procedure that ties them together.

## Procedure
1. **Brief** in one paragraph: who (patient at 11pm), the one job of the screen, the one number or image that matters.
2. **Hero**: one element per screen is the star (ring, medallion, photo, 3D object), centered, 60-90% width. Only ONE element may be 100% wide; the rest is centered, floating or narrower (80-94%).
3. **Glass kit** (shared by the prototype and the Vue PWA, same CSS tokens in `packages/brand`): 3 glass levels, specular inset edge, blur 22-30px, capsule controls (`width:fit-content`, centered). Colour is signal: at most 2 saturated hues per viewport; Yes/No and stages are neutral glass with an accent ring.
4. **Accent**: per tenant from `app_config` (CSS var `--pri`); NeoSleep default teal `#0B6B62`. Never hardcode a hue in a component.
5. **Motion**: one wow moment per screen (count-up, ring fill, sheen sweep, spring pop); stagger lists; first card of a list only animates; everything off under `prefers-reduced-motion`.
6. **3D** (hero screens only: recording, milestone, device): step 1 CSS 3D tilt (`perspective` + rotateX/Y keyframes, cheap, works in iOS); step 2 WebGL with three.js (~150 KB, lazy-loaded only on those screens): device model and moon, gyroscope parallax. iOS needs a user tap to grant `DeviceOrientationEvent.requestPermission()`; always keep the CSS fallback.
7. **Photos**: slots with scrim; Unsplash/Pexels/Pixabay only, credits in `CREDITS.md`, replace before production.
8. **Verify**: WebKit screenshots at 390x844 light and dark; run `design-panel`; then the phone checklist below.

## Phone checklist (real iPhone)
- [ ] iOS gyroscope permission requested from a tap, with fallback
- [ ] 60 fps on iPhone SE (blur layers <= 3 visible, no animated blur)
- [ ] Dark mode checked
- [ ] Notch and home indicator (`env(safe-area-inset-*)`)
- [ ] Touch targets >= 44px, reduced motion honoured
