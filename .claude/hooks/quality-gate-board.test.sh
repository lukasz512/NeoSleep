#!/usr/bin/env bash
# Self-test for lib/board-verdict.sh (CORE-327): the Stop hook reads the board's verify result
# instead of demanding a hand-written devVerified marker.
# Usage: bash .claude/hooks/quality-gate-board.test.sh
set -uo pipefail
DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
# shellcheck source=lib/board-verdict.sh
source "$DIR/lib/board-verdict.sh"
FAILS=0

ok() { if [ "$2" = "$3" ]; then echo "  ok   $1"; else echo "  FAIL $1 (got '$2', want '$3')"; FAILS=$((FAILS + 1)); fi; }

echo "board_verdict"
ok "pass is accepted" "$(printf '%s' '{"item":{"key":"NEO-1","verify_state":"pass"}}' | board_verdict)" pass
ok "pending waits" "$(printf '%s' '{"item":{"key":"NEO-1","verify_state":"pending"}}' | board_verdict)" pending
ok "no state yet waits" "$(printf '%s' '{"item":{"key":"NEO-1","verify_state":null}}' | board_verdict)" pending
ok "fail names the fix ticket and the run" \
  "$(printf '%s' '{"item":{"key":"NEO-1","verify_state":"fail","fix_item":"NEO-9","verify_run_url":"https://x/run/1"}}' | board_verdict)" \
  "fail NEO-9 https://x/run/1"
ok "fail without a fix ticket" \
  "$(printf '%s' '{"item":{"key":"NEO-1","verify_state":"fail","verify_run_url":"https://x/run/1"}}' | board_verdict)" \
  "fail - https://x/run/1"
ok "garbage is unknown" "$(printf '%s' 'not json' | board_verdict)" unknown
ok "empty input is unknown" "$(printf '' | board_verdict)" unknown

[ "$FAILS" -eq 0 ] && echo "all ok" || { echo "$FAILS failed"; exit 1; }
