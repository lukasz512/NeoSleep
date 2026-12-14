## Refined User Story: The flake hunt runs on ready work and tells a broken test from a flake

**Classification**: feature (internal tooling). Reshapes CORE-58's hunt.
**Raw input**: "These flake tests keep failing, refactor them properly and think whether we need them at all" (Łukasz, 2026-12-10). Decisions: forms flake-hunt-r1 (D1 to D5) and flake-hunt-r2 (E1 to E4).

### As the person who merges to dev, I want the hunt to run only on ready work and to say whether a failure is a broken test or a flake, so that a red check always means something and I never read logs to find out

### Audit result (2026-12-10)
- Failed hunts on work branches were 19 of 20 and 20 of 20 repeats: broken tests, not flakes (CORE-432, CORE-435, CORE-437). Each burned 20 to 35 minutes on 6 jobs and repeated the plain CI failure.
- Nightly runs on dev were green on 8, 9 and 10 December.

### Acceptance Criteria
- [ ] AC1: a plain push to a work branch starts no hunt; the `ready` label on a PR, or `pnpm hunt` from the session (dispatch with `ready=true`), starts it. Other labels start nothing (`flake-hunt-plan.test.mjs`, `hunt.test.mjs`).
- [ ] AC2: a ready hunt runs the specs changed vs dev 10 times on WebKit, then 3 times on chromium and firefox, and the legs are merged into one verdict per test and engine (`flake-hunt-plan.test.mjs`, `flake-report.test.mjs`).
- [ ] AC3: the report splits "always fails" (failed on every run, a broken test, turns the run red) from "fails sometimes" (a flake, listed, never red) (`flake-report.test.mjs`).
- [ ] AC4: the ubuntu-latest leg stays a measurement and never turns the run red (workflow `continue-on-error`, unchanged from CORE-58).
- [ ] AC5: on Sunday the nightly run is the deep audit of the whole suite, 5 times on WebKit then 3 times on chromium and firefox (about 70 min, inside the 120 min job timeout; CORE-491); other nights stay WebKit 3 times (`flake-hunt-plan.test.mjs`).

### Not in this ticket (follow-ups, decided in r2)
- A comment on the branch ticket and a "Flaky tests" ticket (E2): CI has no board token, so this needs the session or a board endpoint. Goes to CORE-451.
- The weekly audit report Artifact (E4) and the pre-release deep run (E3 second half): CORE-451.
- Fail-fast on a deterministic failure: Playwright cannot stop one test's repeats, so the "always fails" verdict is read at the end instead.
- The quality-gate check that a hunt result exists at handover (E1): CORE-451.

### Stakeholder Notes
- 👤 User: Łukasz and the Claude sessions. 🏢 Client / 🩺 Patient / ⚖️ Compliance: no effect. 🚀 Platform: CI only, no tenant data.
