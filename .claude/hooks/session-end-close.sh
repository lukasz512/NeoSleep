#!/usr/bin/env bash
# SessionEnd hook (CORE-388 AC5): when Łukasz runs /clear, ask the board to close the ticket of this
# worktree. `board.mjs close` checks the Definition of Done (.claude/done-checklist.json), closes it
# when everything is met, marks it ready-to-close when only the merge is missing, and otherwise
# comments the gap list. It never throws; a hook cannot block /clear anyway.

ticket_from_branch() {
  # worktree-core-388-done-gate -> CORE-388 ; neo-261-x -> NEO-261
  local b="${1#worktree-}"
  if [[ "$b" =~ ^([A-Za-z]+)-([0-9]+)(-|$) ]]; then
    printf '%s-%s' "$(printf '%s' "${BASH_REMATCH[1]}" | tr '[:lower:]' '[:upper:]')" "${BASH_REMATCH[2]}"
  fi
}

main() {
  command -v jq > /dev/null 2>&1 || exit 0
  local input reason cwd branch key
  input="$(cat)"
  reason="$(printf '%s' "$input" | jq -r '.reason // empty' 2> /dev/null)" || exit 0
  [ "$reason" = "clear" ] || exit 0
  cwd="$(printf '%s' "$input" | jq -r '.cwd // empty' 2> /dev/null)"
  [ -n "$cwd" ] || exit 0
  branch="$(git -C "$cwd" rev-parse --abbrev-ref HEAD 2> /dev/null)" || exit 0
  key="$(ticket_from_branch "$branch")"
  [ -n "$key" ] || exit 0
  if [ -n "${SESSION_END_CLOSE_CMD:-}" ]; then
    "$SESSION_END_CLOSE_CMD" close "$key" > /dev/null 2>&1 || true
  else
    local root
    root="$(git -C "$cwd" rev-parse --show-toplevel 2> /dev/null)" || exit 0
    node "$root/infrastructure/scripts/board.mjs" close "$key" > /dev/null 2>&1 || true
  fi
  exit 0
}

[ "${1:-}" = "--source-only" ] || main
