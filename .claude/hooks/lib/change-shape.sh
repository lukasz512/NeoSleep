#!/usr/bin/env bash
# Which kind of handover a branch needs (CORE-175, decision slim-r1 D2). Source it, then
# `change_shape <newline-separated paths>` → "full" or "light".
#   full  = UI or feature: any .vue/.css/.scss, a view, an API route or a migration.
#           Needs the full ship-artifact page (before/after, 3 sections, Change Index row).
#   light = everything else (service fix, hooks, docs, config). One board comment with
#           the PR link and the before/after is the handover: `build.mjs light … --post`.

FULL_SHAPE_REGEX='\.(vue|css|scss)$|^apps/[^/]+/src/(views|routes)/|^apps/api/migrations/'

# CORE-278 (Łukasz, 2026-11-29): every task gets the full Artifact with a before/after view,
# so the light handover is retired. FULL_SHAPE_REGEX stays for callers that report why.
change_shape() {
  echo full
}
