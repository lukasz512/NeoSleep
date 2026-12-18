## Refined User Story: HTML decks: seed the MX deck per tenant (CORE-500 slice 4)

**Classification**: seed data (no new table, one startup hook, one shipped HTML file)
**Raw input**: AC8 of `docs/stories/core-500-html-deck-presenter.md`. Łukasz and Alfred's Spanish deck ("NeoSleep", the Slides artifact) must be visible in Presentaciones.

### As a rep or admin of a tenant that operates in Mexico, I want the MX deck already in Presentations, so that I can open and present it without importing anything.

### Findings that shape the scope
- The assembled deck is one self-contained HTML document (CSS, 10 slides, images inlined), 5.6 MB, under the 8 MB cap. Too large for a .sql migration, so it ships as `apps/api/seed/mx-deck.html`.
- It is seeded at API startup into every active tenant whose `country_codes` include MX, keyed by `metadata.seed = 'mx-deck'`: idempotent, and an admin's in-app edits are never overwritten.
- Tenants are separate schemas, so each gets its own copy and cannot see another tenant's.

### Acceptance Criteria (each one becomes a tagged test, @CORE-521 ACn)
- [ ] AC8 The MX deck is seeded in the tenant schema (once, 10 slides, images inlined, a rep opens it) and a tenant cannot read another tenant's deck (real DB).
- [ ] AC9 A presented slide gets the deck's own `:root` variables and `body` colour and font, so light slides are readable.
- [ ] AC10 The slide's page-number footer shows the slide's own number.

### Open Questions
- none
