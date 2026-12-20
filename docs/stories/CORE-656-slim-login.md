# CORE-656: Slim down the login screen

Lighthouse (mobile) scored /login 55. The largest cost was the full Material Design Icons set: a 516 KB CSS
(7,400 icon classes) and a 394 KB font, loaded on every route although the app uses about 110 icons.

## Acceptance criteria

- AC1: The app no longer imports the full `@mdi/font` stylesheet; it imports a generated subset.
- AC2: Every `mdi-*` icon written in source, and every icon Vuetify's own components draw, exists in the subset CSS.
- AC3: The subset font is under 20 KB and holds a glyph for every icon in the subset CSS.
- AC4: The login screen does not load the signed-in app shell or the patient shell: `AppLayout` and `PatientLayout` are lazy chunks, `PublicLayout` stays eager.
- AC5: In a real browser, /login downloads no signed-in shell chunk and no font over 50 KB, its icons (password eye) still draw, and after signing in the app shell loads and shows its icons.

## Notes

- `pnpm --filter @neo/vuetify build:mdi-subset` regenerates `packages/vuetify/src/mdi-subset.css` and the font after a new icon is used; AC2 tells you when it is needed.
- Target, measured not asserted: mobile Lighthouse performance of pwa-dev /login >= 80. Local before/after is in the Artifact; the pwa-dev number comes after deploy.
