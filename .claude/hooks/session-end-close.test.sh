#!/usr/bin/env bash
# Self-test for session-end-close.sh (CORE-388 AC5).
# Usage: bash .claude/hooks/session-end-close.test.sh
set -uo pipefail
DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
FAILS=0
TMP="$(mktemp -d)"
trap 'rm -rf "$TMP"' EXIT

ok() { if [ "$2" = "$3" ]; then echo "  ok   $1"; else echo "  FAIL $1 (got '$2', want '$3')"; FAILS=$((FAILS + 1)); fi; }

# Stand-in for `node board.mjs close <KEY>`: records its arguments.
printf '#!/usr/bin/env bash\necho "$@" >> "%s/calls"\n' "$TMP" > "$TMP/fake-board"
chmod +x "$TMP/fake-board"

run() {
  rm -f "$TMP/calls"
  printf '%s' "$1" | SESSION_END_CLOSE_CMD="$TMP/fake-board" bash "$DIR/session-end-close.sh" > /dev/null 2>&1
  if [ -f "$TMP/calls" ]; then tr -d '\n' < "$TMP/calls"; else echo none; fi
}

echo "ticket_from_branch"
# shellcheck source=session-end-close.sh
source "$DIR/session-end-close.sh" --source-only
ok "worktree branch gives the key"   "$(ticket_from_branch worktree-core-388-done-gate)" CORE-388
ok "neo branch gives the key"        "$(ticket_from_branch worktree-neo-261-resources)" NEO-261
ok "a bare ticket branch works"      "$(ticket_from_branch core-12-x)" CORE-12
ok "dev has no ticket"               "$(ticket_from_branch dev)" ""
ok "a branch without a number has none" "$(ticket_from_branch worktree-cleanup)" ""

echo "session-end-close.sh"
mkdir -p "$TMP/repo"
git -C "$TMP/repo" init -q -b worktree-core-388-done-gate
ok "/clear closes the ticket of the branch"  "$(run "{\"reason\":\"clear\",\"cwd\":\"$TMP/repo\"}")" "close CORE-388"
ok "another end reason does nothing"         "$(run "{\"reason\":\"logout\",\"cwd\":\"$TMP/repo\"}")" none
git -C "$TMP/repo" checkout -q -b dev-x
ok "a branch without a ticket does nothing"  "$(run "{\"reason\":\"clear\",\"cwd\":\"$TMP/repo\"}")" none
ok "garbage input does nothing"              "$(run 'not json')" none

[ "$FAILS" -eq 0 ] && echo "all passed" || { echo "$FAILS failed"; exit 1; }
