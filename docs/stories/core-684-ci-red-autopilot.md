## Refined User Story: CI-red autopilot

**Classification**: feature (harness change)
**Raw input**: On CORE-568 CI went red 3 times on tests unrelated to the diff; each time the human saw it first. ci-wait only reports state, the Stop hook only says "wait". A stale local test schema (test.territory missing) blocked pre-push until sync-test-schema was run by hand.

### As Łukasz, I want a session to classify a red CI run and act on it alone, within ci-autofix.json limits, so that I only hear about red CI when it needs a human, and with evidence.

### Stakeholder Notes
- 👤 User: the only user is Łukasz plus the Claude sessions; today every red run is a manual triage.
- 🏢 Client: no tenant-facing change.
- 🩺 Patient: no downstream patient effect.
- 🚀 NeoCRM/Platform: harness-only; cuts token and attention cost per ticket.
- ⚖️ Compliance: no early flags. A quarantine list must never hide a failure silently.

### Medical-Industry Trend Check
n/a — internal change

### Acceptance Criteria
- [ ] AC1: CI goes red on a branch → the next ci-wait exit writes a classification (`branch-caused` | `red-on-dev` | `flake`) with evidence (failed tests, diff overlap, dev run id) into the quality-gate marker.
- [ ] AC2: a red run classified `flake` → exactly one rerun of the failed jobs, no human ping; a second red on the same test is reclassified, not rerun again.
- [ ] AC3: a red run classified `branch-caused` → one fix attempt, counted in `failedRuns`, inside `allowedFixScope`.
- [ ] AC4: attempts exhausted (`maxFixAttempts`) → escalation to Łukasz with the evidence (classification, tests, run URLs) and the ticket moved per `exhaustedStatus`.
- [ ] AC5: any outcome writes one line on the ticket ("red on dev too / flake / my diff") plus a board comment.
- [ ] AC6: pre-push finds a stale local test schema → runs sync-test-schema, then the test gate proceeds; a failing sync stops the push with its error.

### Decided by default (test proves it)
- Rerun is `gh run rerun --failed`, at most once per sha.
- A quarantined test still runs and still reports; quarantine only changes the classification to `flake`, never skips.

### Open Questions
See the decision form (5 questions from the ticket).

### Hand-off
→ `/arch assess` not needed (no schema). → `/dev feat` after the answers.
