#!/usr/bin/env bash
# PreToolUse hook (Artifact): blocks publishing a hand-written page (CORE-379).
#
# Every page Łukasz reads comes from a skill template (/ship-artifact, /decision-form), which
# carries the brand, the header and the 3 links. A hand-rolled HTML page once slipped through
# because Artifact is allowlisted and nothing inspected the file. The templates start with
# `<!-- built-by: skill-template -->`; a page without it is denied.
#
# Only a page publish is checked: calls with an asset flag, a type_url, or a non-publish
# action (read, list, delete, open, pin, quickstart) pass, as do supporting files.
set -uo pipefail

INPUT="$(cat)"
ACTION="$(printf '%s' "$INPUT" | jq -r '.tool_input.action // "publish"')"
[ "$ACTION" != "publish" ] && exit 0
[ "$(printf '%s' "$INPUT" | jq -r '.tool_input.asset // false')" = "true" ] && exit 0
[ -n "$(printf '%s' "$INPUT" | jq -r '.tool_input.type_url // empty')" ] && exit 0

FILE_PATH="$(printf '%s' "$INPUT" | jq -r '.tool_input.file_path // empty')"
[ -z "$FILE_PATH" ] && exit 0
# Only a page (.html/.htm/.md) is checked; a typed artifact's data files (a Slides deck.json,
# its .css) are not pages and pass (CORE-431).
case "$(printf '%s' "$FILE_PATH" | tr '[:upper:]' '[:lower:]')" in
  *.html|*.htm|*.md) ;;
  *) exit 0 ;;
esac

if [ -f "$FILE_PATH" ] && head -c 4096 "$FILE_PATH" | grep -q '<!-- built-by: skill-template -->'; then
  exit 0
fi

jq -n --arg p "$FILE_PATH" '{
  hookSpecificOutput: {
    hookEventName: "PreToolUse",
    permissionDecision: "deny",
    permissionDecisionReason: ("Blocked: " + $p + " was not rendered from a skill template. Hand-written Artifact pages are not allowed (CORE-379): use /ship-artifact (build.mjs render) for a change, or /decision-form for questions or a yes/no `checklist` of any length (never a Claude Docs doc, CORE-636), so the page carries the brand, the header and the 3 links.")
  }
}'