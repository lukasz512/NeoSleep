## Refined User Story: CI gives a fast, trustworthy verdict (CORE-763)

**Classification**: feature (CI infrastructure)
**Raw input**: job "test" takes ~42 min; pwa e2e fails on a different unrelated set of tests every run; the first fail shows only at the end. Measure, fail fast, shard, fix flaky causes (no retry/skip), report once.

### Measured (runs 52160119252, 52166165803, 52401658388 on core-670-owner-panel, PR #770)
- Setup + lint + typecheck ≈ 3 min; api tests 6-8 min; pwa/ui/web unit ≈ 3 min; so e2e starts ≈ 13 min in.
- e2e ran **760 tests on 2 workers, Chromium + WebKit, every spec**: 2 of 3 runs were killed by the 35-min step timeout (the "fail" was a timeout, not a test), the third took 30.9 min with 2 failed + 2 flaky.
- Root cause 1: `ci-scope` only treats `worktree-*`, `worker/*`, `claude/*` as work branches. `core-670-owner-panel` is none of them, so its PR was scoped like a merge to dev: every spec on two engines, with no push run to mirror.
- Root cause 2: one serial job; the first e2e failure is only visible when the whole run ends.
- Failures cluster on 5 s `toBeVisible` expects right after a fresh navigation (patient-request-form, inbox-view, not-found-page, tile-appointment): cold Vite compile of routes the warm-up never opens, under 2 workers x 2 engines load.

### As the person who merges, I want CI to say within minutes what broke and on which test, so that I never wait 40 minutes for an unrelated flake.

### Stakeholder Notes
- 👤 User: Łukasz and the Claude sessions waiting on CI.
- 🏢 Client: none directly; faster releases.
- 🩺 Patient: no downstream effect.
- 🚀 NeoCRM/Platform: every tenant ships through this pipeline.
- ⚖️ Compliance: no early flags.

### Medical-Industry Trend Check
- n/a — internal change

### Acceptance Criteria
- [ ] AC1 A PR from any own branch name (e.g. `core-670-owner-panel`, not only `worktree-*`) runs only the specs its diff can break, on Chromium, so the e2e step no longer runs 760 tests on two engines.
- [ ] AC2 The e2e step is split into parallel shards and stops after a few failures, so the first failure shows in minutes and the run ends in about a quarter of the time.
- [ ] AC3 When e2e fails, one comment/summary lists the failed test names and the link to the log, instead of silence until the end.
- [ ] AC4 The warm-up opens every route the flaky specs hit first, so a cold compile no longer eats their 5 s expects (no retry added, no test skipped).

### Open Questions
- none (defaults decided: Chromium-only on PRs, full Chromium+WebKit stays on dev/prod pushes)

### Hand-off
→ `/dev` (self-contained)
