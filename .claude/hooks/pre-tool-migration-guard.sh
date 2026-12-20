#!/usr/bin/env bash
# PreToolUse hook (Edit|Write): migrations are immutable once on dev (CORE-381 phase 2).
#
# Editing a numbered migration that already exists on origin/dev would diverge fresh databases
# from migrated ones. New files, and files that exist only on this branch, pass. A change to
# merged schema goes in a NEW numbered migration.
set -uo pipefail

INPUT="$(cat)"
FILE="$(printf '%s' "$INPUT" | jq -r '.tool_input.file_path // empty')"
case "$FILE" in
  */apps/api/migrations/[0-9]*.sql) ;;
  *) exit 0 ;;
esac

DIR="$(dirname "$FILE")"
[ -d "$DIR" ] || exit 0
ROOT="$(git -C "$DIR" rev-parse --show-toplevel 2>/dev/null)" || exit 0
REL="${FILE#"$ROOT"/}"

if git -C "$ROOT" cat-file -e "origin/dev:$REL" 2>/dev/null; then
  jq -n --arg p "$REL" '{hookSpecificOutput:{hookEventName:"PreToolUse",permissionDecision:"deny",permissionDecisionReason:("Blocked: " + $p + " is already on dev. Migrations are immutable: add a NEW numbered migration instead (CLAUDE.md, Database).")}}'
fi
exit 0
