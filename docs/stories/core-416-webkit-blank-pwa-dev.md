# CORE-416 — The dev UI smoke catches a blank page on iPhone WebKit

**As** Łukasz checking pwa-dev after a merge, **I want** the UI smoke to fail on a blank page, a "Load failed" report or a refused login, **so that** an iPhone-only blank screen is never reported as green.

## Acceptance criteria
- [x] AC1: A page whose body holds no real text counts as blank and fails the smoke. (`smoke-dev-ui.lib.test.mjs`)
- [x] AC2: A warn-level "Load failed" report from the app fails the smoke; other warnings only print. (`smoke-dev-ui.lib.test.mjs`)
- [x] AC3: A refused login (429, 401, 403) is named in the failure instead of a bare timeout. (`smoke-dev-ui.lib.test.mjs`)
- [x] AC4: The smoke signs in once per run and reuses the session for the other browsers, so it spends one login of the 10 per 15 min limit. Proven by running it against pwa-dev on Chromium desktop, Chromium phone and WebKit iPhone.

### Open Questions
- The WebKit blank did not reproduce on 2026-12-07 (3 routes x 3 runs green). Root cause unconfirmed; the smoke now fails loudly if it returns.
