## Refined User Story: Territories rewrite (epic)

**Classification**: epic / architecture + security. Supersedes the partial stories `unified-territory-scope-ltree`, `territory-admin-drilldown-and-geo-model`, `region-access-one-scope-rule`, `multi-region-patient-access`, `hco-region-territory-migration`, `hcp-hco-territory-redesign`.

**Raw input**: Łukasz, 2026-12-07: markets are PL, MX and soon US. Territories must be set up from the app (provinces first, then municipalities, cities and so on). One database for now, so a doctor or patient in MX sees only MX, PL only PL. Rewrite the whole thing.

### As a platform operator, I want one territory tree with country as a hard wall, so that each market's data stays inside that market on a single database and a new country is configuration, not code.

### Decisions (round territories-r1, 2026-12-07)
- D1: countries live in the database; a tenant enables them with a flag (`platform.tenants.country_codes`).
- D2: country is a hard wall for everyone except a global admin; every record has a country.
- D3: global admin manages everything; a manager manages only below their own territory.
- D4: a user may hold several territories of any level. The wall forces them into one country (global admin excepted). This is Claude's reading of D2+D4 and still needs Łukasz's confirmation.
- D5: first level comes from an official list, deeper levels are fetched on demand through the same permission path as D3.

### Decisions (round territories-view-r1, 2026-12-07: the Territories module)
- V1: the view stays as a module: country tabs (only countries enabled for the tenant) over an expandable tree with child and user counts, editing in a side panel.
- V2: admin has full access; a manager adds and edits only below their own territory. Assumed: a manager sees only their own subtree, no read-only path above it (to confirm).
- V3: level 1 (voivodeships, states) comes from the official list, read-only.
- V4: municipalities and cities are added by hand in the tree ("add under" on a node, parent preset). CSV import is out of scope for this phase.
- V5: CORE-401 starts now; the view mock-up is prepared in parallel, ready before CORE-403.
- Defaults for the view: kind and parent are constrained by level rules; the country list comes from the DB and tenant flag, not code (guard spec in CORE-402).

### Defaults (each backed by a test)
1. One concept: the territory tree (ltree). `country_code` and `region` derive from it; free-text region and lookup `region` go away.
2. `territory_user` (dead table) is dropped after confirming nothing reads it.
3. Deleting a territory with children is blocked.
4. Calendar, search, clinical queues, notifications and patient summary get the same scope filter as the list queries.
5. A doctor sees only own or care-team patients and only inside their country; a patient sees only doctors of their country.
6. Records with no territory are backfilled from country_code/region; unresolved ones are flagged and visible only to a global admin.
7. No PL/MX literals outside i18n and seed data (guard spec).

### Phases (child tickets)
1. **Country wall (security)**: scope every unscoped endpoint, doctor and patient country wall, remove the NULL-territory fallback after backfill.
2. **Model and migration 077+**: country catalog, tenant flag, derive country/region, drop duplicates, resync `create_tenant_schema()`.
3. **Admin from the app**: territory screen with drill-down, manager limited to own subtree, multi-territory user grants.
4. **Deeper levels**: official-source import for level 1, on-demand children, US states/counties, MX municipios, PL powiaty/gminy.

### Epic outcomes
The epic ships no code itself. Each outcome becomes an acceptance criterion with a `@<ticket> ACn` test in its child story: CORE-401 (OUT1, OUT2), CORE-402 (OUT3, OUT8), CORE-403 (OUT4, OUT5, OUT6), CORE-404 (OUT7).
- OUT1 An MX user, doctor or patient gets no PL row from any endpoint (list, detail, search, calendar, notifications, queues).
- OUT2 A global admin sees all countries; a country-scoped admin sees only theirs.
- OUT3 Every new identity, organization and appointment gets a territory; a write without one is rejected.
- OUT4 Admin adds a country from the app and enables it for a tenant; it then appears in every country picker without a deploy.
- OUT5 A manager can create and edit nodes only below their own territory; any other node is rejected.
- OUT6 A user can hold several territories in one country; a second country is rejected unless the user is a global admin.
- OUT7 Level-1 nodes load from the official list; children of a node load on demand and are refused outside the caller's subtree.
- OUT8 No free-text `region` is written anywhere; `country_code` always equals the nearest country ancestor.

### Still open
- V2 reading above (manager sees only their own subtree).
- D4 reading above (one country per user).
- Doctor serving two countries: no, until a later decision.
- US data source and legal review before any US patient data is stored.
- Prod and dev share one database until about mid-December, so migrations must be safe for both.
