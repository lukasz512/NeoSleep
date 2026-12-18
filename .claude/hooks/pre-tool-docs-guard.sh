#!/usr/bin/env bash
# PreToolUse hook (Claude Docs connector): blocks creating a doc as a way around the template guard (CORE-636).
#
# pre-tool-artifact-guard.sh refuses hand-written pages (CORE-379). Creating a Claude Docs doc
# is the same thing by another route: it has no brand, no header and no 3 links, and a
# list there cannot be answered with yes/no. So a create is denied unless Łukasz allowed it
# for this session by touching .claude/local/docs-ok. Edits, reads and comments pass.
set -uo pipefail

INPUT="$(cat)"
# A create carries container.create (batch) or container.kind=project with create.
if [ "$(printf '%s' "$INPUT" | jq -r '(.tool_input.container.create // empty) | type')" != "object" ]; then
  exit 0
fi

ROOT="${CLAUDE_PROJECT_DIR:-$(git rev-parse --show-toplevel 2>/dev/null || pwd)}"
MAIN="$(git -C "$ROOT" worktree list --porcelain 2>/dev/null | awk '/^worktree /{print $2; exit}')"
for base in "$ROOT" "${MAIN:-$ROOT}"; do
  [ -f "$base/.claude/local/docs-ok" ] && exit 0
done

jq -n '{
  hookSpecificOutput: {
    hookEventName: "PreToolUse",
    permissionDecision: "deny",
    permissionDecisionReason: "Blocked (CORE-636): do not create a Claude Docs doc to get around the Artifact template guard. Use /decision-form (questions, or a `checklist` of any number of yes/no items) or /ship-artifact (a change). If Łukasz explicitly wants an editable doc, he creates .claude/local/docs-ok."
  }
}'
