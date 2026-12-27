## Refined User Story: One artifact system and metrics statusline

**Classification**: feature (workflow change touching every future task)
**Raw input**: Lukasz skips chat text and reads only artifacts, which differ per task. He wants one consistent artifact system, colour-coded by kind (infra, UI, ...), with a version number and clear description, interactive enough that most answers are given inside it, later embedded in the admin window next to the work board. Small changes: artifact + PR, he merges, tests run, he gets only "tests passed". The statusline should also measure the parameters that help optimise the work.

### As the platform owner, I want every task to end in one typed, versioned, interactive artifact so that I read one consistent page, answer inside it, and see session metrics at a glance.

### Stakeholder Notes
- 👤 User: Lukasz is the only reader today; he dictates, so answers must be clickable or dictatable into fields on the page, not typed in chat.
- 🏢 Client: no tenant effect now; the later admin embedding makes it a platform feature other staff could use.
- 🩺 Patient: no downstream patient effect. The security/compliance and prod-bug types exist so risky changes get a clear review page.
- 🚀 NeoCRM/Platform: groundwork for moving dev into the admin window; build the header and types as data (type, colour, status, version) so the admin view can render the same records.
- ⚖️ Compliance: no early flags. Artifacts must not carry patient data or secrets.

### Medical-Industry Trend Check
- n/a — internal tooling change

### Decided by default — test proves it
- Every type renders the same header (type, colour, status marker, version line, ticket, what/why, answer area). Test: header present in each of the 8 templates.
- Colour of each type is legible in light and dark themes. Test: screenshot of each type in both themes.
- Version line format `v<n> · <dd.mm> · <what changed>`. Test: unit test on the formatter.
- CI state on the statusline refreshes less often than the other metrics and never blocks the prompt. Test: statusline script returns within a time budget with GitHub unreachable.
- Statusline never prints secrets or patient data. Test: output contains only the eight agreed fields.

### Acceptance Criteria (each one becomes a tagged test — CORE-182)
- [ ] AC1: Lukasz opens an artifact of any of the 8 types (small change, UI, infra/CI/deploy, data/migrations, questions/decisions, report/analysis, security/compliance, prod bug) → he sees the same header with the type colour, a status marker (waiting for him, done, blocked), the ticket and a short what/why.
- [ ] AC2: A task is republished → the header shows `v<n> · date · what changed`, and the number goes up each time.
- [ ] AC3: Lukasz clicks or dictates answers inside the artifact → they reach the Claude session and are still shown after a reload.
- [ ] AC4: A small change ends with an artifact and a PR and no question round → after Lukasz merges, tests run and he gets one "tests passed" notice.
- [ ] AC5: After the merge the tests are red → he gets an alert instead of silence, and the artifact status becomes blocked.
- [ ] AC6: A session is running → the statusline shows context %, session cost, ticket key, branch/worktree, session time, model, CI state and changed files/lines.
- [ ] AC7: GitHub is unreachable → the statusline still shows the other metrics and marks CI state as unknown.

### Open Questions
none (all product decisions answered in the CORE-695 form, 2026-12-20)

### Hand-off
→ `/arch assess artifact system` — header/type data model that the admin window can reuse later
→ `/dev feat artifact-types` — templates on top of ship-artifact and decision-form, then statusline script
