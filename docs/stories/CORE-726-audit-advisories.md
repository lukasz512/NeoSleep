# CORE-726: Clear the new high advisories from pnpm audit

Three high advisories published after 2026-12-20 (parse5 < 8.1.1 via jsdom, domutils <= 4.0.2 via htmlparser2) made the
CORE-547 audit test fail on every branch.

## Acceptance criteria

- AC1: `pnpm audit --audit-level high` reports no high or critical advisory (the existing CORE-547 test).

## Notes

- Fixed with root `pnpm.overrides` (`parse5` ^8.1.1, `domutils` ^4.1.0). The pwa, ui and sanitize-html (`documentContent`) suites stay green.
