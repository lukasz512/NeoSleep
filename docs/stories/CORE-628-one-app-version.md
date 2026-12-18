## CORE-628 — One app number everywhere

**Source**: Łukasz, 2026-12-18: the installed window title said 1.2.0.561 while the DEV badge said 1.2.0.544; one number, always matching.

### Acceptance criteria
- AC1 — A running bundle that is behind the deployed build (version.json differs from its own number) asks for an update and converges without a manual refresh.
- AC2 — The window title (manifest name), the badge and the diagnostics report carry the same number.
