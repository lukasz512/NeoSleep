# CORE-670 Owner Panel: Development section

## Story
As the platform owner (admin and platform staff), I want the Panel to open with everything that waits for my answer, so development is never blocked on me.

## Context
Mockup approved by Łukasz (CORE-669 Artifact https://claude.ai/artifact/BduWqgqDZJxb4EncYz6NGv): one compact table in the neoCRM shell; style may still change, the plan stays. The Patients strip is a follow-up ticket (needs a kpi_snapshot endpoint).

## Decided
- Source is the work board API (`GET /api/v1/platform/work/items`), no new table. The server has no "waiting for owner" flag, so: Artifact rows = `needs_review` items not yet on dev/prod or labelled `hold` (same rule as `waitingForReview` in board.mjs); Decision / Form rows = open items carrying label `decision` / `form`.
- Oldest first; age from `status_changed_at`; 5+ days is flagged red with the number, not by colour alone.
- Counts (Building, Needs Review, Done this week) come from the list response `counts`.
- Visible only to platform staff; other admins keep today's Panel cards.

## Acceptance criteria
- [ ] AC1: A platform-staff admin opening the Panel sees the Development table with Needs Review items that wait for review, oldest first, each with ticket key, title, age and a link to the card.
- [ ] AC2: Open items labelled `decision` or `form` appear as Decision / Form rows with their own action text.
- [ ] AC3: The header shows Building, Needs Review and Done this week counts.
- [ ] AC4: An item waiting 5 or more days shows its age flagged.
- [ ] AC5: An admin who is not platform staff sees no Development section and no error; a doctor still sees the Doctor Panel.
- [ ] AC6: At the very end of the Panel a Doctors section shows totals: all doctors, new (added in the last 30 days), active (referred a patient in the last 30 days) and inactive (the rest), each as a number.
- [ ] AC7: Platform-staff admins see the Doctors section below Development; a doctor never sees it.
- [ ] AC8: On a phone (390 px) the Panel has no sideways scroll and each queue row stacks: chip, key and age, then the title, then the action.

Doctors defaults (a test settles them, not asked): "new" = `practitioner` created within 30 days; "active" = referred a patient within 30 days (patient.practitioner_id); counts come from one API endpoint on the tenant `practitioner` table. Added by Łukasz 2026-12-19 ("na samym końcu").

## Follow-ups
- Patients strip (visits, forms, orders, stalls) from kpi_snapshot.
- Decision forms are Artifacts, not DB rows: if labels prove clumsy, record pending decisions on the board item.
