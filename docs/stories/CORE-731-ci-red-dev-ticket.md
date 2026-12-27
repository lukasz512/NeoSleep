## Refined User Story: red CI on dev files its own ticket

**Classification**: workflow change. Today a red dev CI (e.g. a new `pnpm audit` advisory, CORE-547) reaches nobody until a person notices; `ci-failure-handoff` skips dev/prod, `ci-health` only comments on three fixed tickets, and the API forbids the agent token to create tickets.
**Change**: the agent token may create exactly one kind of ticket: team CORE, Approved, urgent, label `ci-red`. A workflow files it when the same failing step repeats on dev; one open ticket per failure.
**Decision made (defaults, change in one place)**: the ticket lands in Approved (Łukasz, 2026-12-27: it must fix itself), so the nightly board-worker takes it in its next run; the card is urgent and labelled `ci-red`.

### Acceptance Criteria
- [ ] AC1: the agent can create a CORE ticket, and it always lands in Approved, urgent, labelled `ci-red`, whatever it asked for; any other team is refused.
- [ ] AC2: the failure signature (failed step + failing test names) is stable and the same failure on two dev runs in a row is the trigger; one red run alone files nothing.
- [ ] AC3: an open `ci-red` ticket with the same signature stops a second one; a closed one does not.
- [ ] AC4: the filing workflow runs on dev CI failures only.

### Out of scope
- Fixing the failure itself (the nightly board-worker does it; this ticket only files the card).
