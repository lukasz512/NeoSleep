#!/usr/bin/env bash
# board_verdict (CORE-327): reads `board.mjs get <KEY>` JSON on stdin and prints what the board
# decided after the merge (board-verify.yml reads CI + the post-deploy smoke test on dev):
#   pass                       the card is verified, nothing more to do
#   fail <fix-ticket|-> <url>  two red runs: a fix ticket was opened
#   pending                    verification has not finished yet (also: no result yet)
#   unknown                    the answer could not be read
board_verdict() {
  local json state
  json="$(cat)"
  state="$(printf '%s' "$json" | jq -r '.item.verify_state // "none"' 2>/dev/null)" || { echo unknown; return 0; }
  [ -n "$state" ] || { echo unknown; return 0; }
  case "$state" in
    pass) echo pass ;;
    fail) printf '%s' "$json" | jq -r '"fail \(.item.fix_item // "-") \(.item.verify_run_url // "-")"' ;;
    pending | none) echo pending ;;
    *) echo unknown ;;
  esac
}
