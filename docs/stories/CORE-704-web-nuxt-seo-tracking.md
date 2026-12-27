# CORE-704: Web rewrite (Nuxt/SSR) for SEO + user tracking — decision

**Classification:** Feature (decision ticket, no code until answers).

## Facts found
- `apps/web` is a client-side Vue SPA (Vite). `index.html` has no title or meta; SEO tags are injected by `useSeoMeta` (unhead) after JS runs, so crawlers that skip JS see an empty page.
- `vue-gtag` (Google Analytics) is wired in `main.ts` when `VITE_GA_ID` is set. There is no consent banner anywhere in `apps/web`: GA fires without consent (GDPR/LFPDPPP gap).
- `apps/pwa` has no analytics at all.
- Routes: /, /about, /contact, /privacy, /help, /careers, /for-patients, /for-professionals, /find-specialist, /evento, /julio. No sitemap or robots in `public/`.

## Five lenses
- User (patients, HCPs finding us via search): need indexable PL/MX pages. Client: not applicable (marketing site). Patient: no clinical effect, but tracking must never touch health data. Platform: any tracker must keep the API as the only trust boundary, no secrets in frontend. Compliance: consent required before non-essential tracking (GDPR/ePrivacy, LFPDPPP); needs `/perspective legal`.

## Acceptance criteria (this decision ticket)
- AC1: the record lists all five decisions D1 to D5 with the chosen option.
- AC2: the record names the four follow-up build tickets, which get their own ACs and tests.

## Draft criteria for the build tickets
- C1: a crawler without JS gets the title, description, hreflang and content of every SEO-listed page.
- C2: no tracking request is sent before the visitor consents.
- C3: usage events from web and PWA reach our database through the API, with no secrets in the client.
- C4: sitemap.xml and robots.txt list the chosen pages in PL and MX.

## Open questions
See the decision form (Nuxt vs Astro vs Vite prerender; SEO pages; analytics store; consent scope; PWA tracking).

## Decisions (Łukasz, 2026-12-20, form core-704-r1)
- D1 Stay on Vite + prerender (vite-ssg); no Nuxt rewrite.
- D2 Indexed pages: home, for-patients, for-professionals, find-specialist, help (PL and MX).
- D3 Own events through the API into our DB, plus a basic Analytics view in the admin panel (he is open to ready-made free tools; a self-hosted one can read the same events later).
- D4 Consent banner on web, plus consent setting in the PWA.
- D5 PWA: events only (screen views and actions), no session replay. Admin panel must show the action events so he can reconstruct what happened.

## Follow-up tickets
1. Prerender + sitemap/robots/hreflang (C1, C4). 2. Consent banner + gate GA (C2). 3. Events API + table + web/PWA client (C3). 4. Admin Analytics view.
