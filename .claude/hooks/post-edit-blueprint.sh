#!/usr/bin/env bash
# PostToolUse hook (Edit|Write): after an edit to a blueprint-governed file, run the blueprint check
# and hand the findings back to Claude right away (CORE-771). Silent when everything passes.
set -uo pipefail
INPUT="$(cat)"
FILE="$(printf '%s' "$INPUT" | jq -r '.tool_input.file_path // empty')"
case "$FILE" in
  */apps/pwa/src/views/Patient*|*/apps/pwa/src/patient/*|*/apps/pwa/src/layouts/Patient*|*/apps/pwa/src/router/routes.ts|*/apps/pwa/src/components/Patient*|*/docs/blueprints/*) ;;
  *) exit 0 ;;
esac
ROOT="$(git -C "$(dirname "$FILE")" rev-parse --show-toplevel 2>/dev/null)" || exit 0
[ -f "$ROOT/infrastructure/scripts/blueprint-check.mjs" ] || exit 0
OUT="$(node "$ROOT/infrastructure/scripts/blueprint-check.mjs" --root "$ROOT" 2>&1)" && exit 0
jq -n --arg o "$OUT" '{hookSpecificOutput:{hookEventName:"PostToolUse",additionalContext:("Blueprint check failed after this edit. Fix before moving on (skill: blueprint-build):\n" + $o)}}'
exit 0
