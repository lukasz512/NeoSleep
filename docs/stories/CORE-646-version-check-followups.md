## CORE-646 — Version check follow-ups

**Source**: code review of CORE-628.

### Acceptance criteria
- AC1 — A stale page tries to reload at most once per deployed number, and that attempt never blocks the service-worker takeover reload.
- AC2 — version.json, the manifest name and the bundle number come from one resolver, and version.json is never cached.
