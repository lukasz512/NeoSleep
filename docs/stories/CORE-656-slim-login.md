# CORE-656: Slim down the login screen

Lighthouse (mobile) scored /login 55. The largest cost was the full Material Design Icons set: a 516 KB CSS
(7,400 icon classes) and a 394 KB font, loaded on every route although the app uses about 110 icons.

## Acceptance criteria

- AC1: The app no longer imports the full `@mdi/font` stylesheet; it imports a generated subset.
- AC2: Every `mdi-*` icon written in source, and every icon Vuetify's own components draw, exists in the subset CSS.
- AC3: The subset font is under 20 KB and holds a glyph for every icon in the subset CSS.
- AC4: The login screen does not load the signed-in app shell or the patient shell: `AppLayout` and `PatientLayout` are lazy chunks, `PublicLayout` stays eager.
- AC5: The mobile Lighthouse performance score of /login measured on pwa-dev is 80 or more.

## Notes

- `pnpm --filter @neo/vuetify build:mdi-subset` regenerates `packages/vuetify/src/mdi-subset.css` and the font after a new icon is used; AC2 tells you when it is needed.
- AC5 is measured after deploy (Artifact), the others are guard tests.
