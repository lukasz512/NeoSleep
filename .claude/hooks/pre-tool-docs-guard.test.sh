#!/usr/bin/env bash
# Self-test for pre-tool-docs-guard.sh (CORE-636).
# Usage: bash .claude/hooks/pre-tool-docs-guard.test.sh
set -uo pipefail
DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
TMP="$(mktemp -d)"
trap 'rm -rf "$TMP"' EXIT
FAILS=0
ok() { if [ "$2" = "$3" ]; then echo "  ok   $1"; else echo "  FAIL $1 (got '$2', want '$3')"; FAILS=$((FAILS + 1)); fi; }

git -C "$TMP" init -q
verdict() {
  local out; out="$(printf '%s' "$1" | CLAUDE_PROJECT_DIR="$TMP" bash "$DIR/pre-tool-docs-guard.sh")"
  [ -z "$out" ] && { echo allow; return; }
  printf '%s' "$out" | jq -r '.hookSpecificOutput.permissionDecision'
}

echo "pre-tool-docs-guard.sh"
CREATE='{"tool_input":{"batch":[],"container":{"kind":"project","create":{"name":"x","doc":{"markdown":"# x"}}}}}'
EDIT='{"tool_input":{"batch":[],"container":{"kind":"project","id":"abc"}}}'
ok "creating a doc is denied"                 "$(verdict "$CREATE")" deny
ok "editing an existing doc passes"           "$(verdict "$EDIT")" allow
mkdir -p "$TMP/.claude/local" && : > "$TMP/.claude/local/docs-ok"
ok "creating passes once docs-ok exists"      "$(verdict "$CREATE")" allow

[ "$FAILS" -eq 0 ] && echo "all passed" || { echo "$FAILS failed"; exit 1; }
