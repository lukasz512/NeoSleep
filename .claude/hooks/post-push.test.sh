#!/usr/bin/env bash
# Self-test for lib/change-shape.sh and post-push.sh (CORE-175).
# Usage: bash .claude/hooks/post-push.test.sh
set -uo pipefail
DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
# shellcheck source=lib/change-shape.sh
source "$DIR/lib/change-shape.sh"
# shellcheck source=lib/ci-wait-lock.sh
source "$DIR/lib/ci-wait-lock.sh"
FAILS=0

ok() { if [ "$2" = "$3" ]; then echo "  ok   $1"; else echo "  FAIL $1 (got '$2', want '$3')"; FAILS=$((FAILS + 1)); fi; }

echo "change_shape (CORE-278: every change gets the full Artifact with before/after)"
ok "a .vue file is full"            "$(change_shape $'apps/pwa/src/components/A.vue')" full
ok "a .scss file is full"           "$(change_shape $'packages/ui/src/x.scss')" full
ok "a new view is full"             "$(change_shape $'apps/pwa/src/views/PatientsView.ts')" full
ok "an api route is full"           "$(change_shape $'apps/api/src/routes/patients.ts')" full
ok "a migration is full"            "$(change_shape $'apps/api/migrations/090_x.sql')" full
ok "a service fix is full"         "$(change_shape $'apps/api/src/services/order.ts\napps/api/src/services/order.spec.ts')" full
ok "hooks and docs are full"       "$(change_shape $'.claude/hooks/quality-gate.sh\ndocs/CLAUDE_WORKFLOW.md')" full
ok "a mix with one .vue is full"    "$(change_shape $'docs/a.md\napps/pwa/src/App.vue')" full
ok "nothing changed is full"       "$(change_shape '')" full

echo "post-push.sh"
EMPTY_MARKERS="$(mktemp -d)"
hook() {
  local out; out="$(printf '%s' "$1" | POST_PUSH_ARTIFACTS_DIR="${MARKER_DIR_FOR_TEST:-$EMPTY_MARKERS}" bash "$DIR/post-push.sh")"
  [ -z "$out" ] && { echo none; return; }
  printf '%s' "$out" | jq -r '.hookSpecificOutput.additionalContext // "none"'
}
OUT="$(hook '{"tool_name":"Bash","tool_input":{"command":"git push -u origin worktree-core-1-x"},"tool_response":{"stdout":"","stderr":"","interrupted":false}}')"
case "$OUT" in *handoff*) ok "a push gets the handover steps" yes yes ;; *) ok "a push gets the handover steps" "$OUT" handoff ;; esac
case "$OUT" in *"/clear"*) ok "it ends with the /clear line" yes yes ;; *) ok "it ends with the /clear line" no yes ;; esac
case "$OUT" in *"before/after"*) ok "it asks for before/after on the card" yes yes ;; *) ok "it asks for before/after on the card" no yes ;; esac
# This test runs on any branch, so both CI answers are valid; a CI branch must get the one wait.
if on_ci_branch "$(git rev-parse --abbrev-ref HEAD 2>/dev/null)"; then
  case "$OUT" in *"ci-wait.mjs --branch"*) ok "a CI branch is told to start one background wait" yes yes ;; *) ok "a CI branch is told to start one background wait" no yes ;; esac
fi
# CORE-497: with a handover already on record, a push says only "wait for CI".
TEST_KEY="$(git rev-parse --abbrev-ref HEAD 2>/dev/null | grep -oiE '(core|neo)-[0-9]+' | head -1 | tr '[:lower:]' '[:upper:]')"
if [ -n "$TEST_KEY" ]; then
  MARKER_DIR_FOR_TEST="$(mktemp -d)"
  printf '{"indexed":true}' > "$MARKER_DIR_FOR_TEST/${TEST_KEY}.json"
  FOLLOW="$(hook '{"tool_name":"Bash","tool_input":{"command":"git push"},"tool_response":{"stderr":""}}')"
  case "$FOLLOW" in *"handover already exists"*) ok "a follow-up push after the handover says only: wait for CI" yes yes ;; *) ok "a follow-up push after the handover says only: wait for CI" "$FOLLOW" "handover already exists" ;; esac
  case "$FOLLOW" in *"/clear"*) ok "the follow-up message has no handover list" no yes ;; *) ok "the follow-up message has no handover list" yes yes ;; esac
  unset MARKER_DIR_FOR_TEST
fi
ok "a non-push command is silent" "$(hook '{"tool_name":"Bash","tool_input":{"command":"git status"},"tool_response":{}}')" none
ok "git push --dry-run is silent" "$(hook '{"tool_name":"Bash","tool_input":{"command":"git push --dry-run origin x"},"tool_response":{}}')" none
ok "a rejected push is silent"    "$(hook '{"tool_name":"Bash","tool_input":{"command":"git push origin x"},"tool_response":{"stderr":"! [rejected] x -> x (non-fast-forward)\nerror: failed to push some refs"}}')" none

echo "lib/ci-wait-lock.sh (CORE-247)"
TMP="$(mktemp -d)"
printf '{"ciBranchPatterns":["worktree-*","worker/*"]}' > "$TMP/ci.json"
on_branch() { if CI_AUTOFIX_FILE="$TMP/ci.json" on_ci_branch "$1"; then echo yes; else echo no; fi; }
ok "a worktree branch runs CI on push"   "$(on_branch worktree-core-1-x)" yes
ok "a worker branch runs CI on push"     "$(on_branch worker/core-1)" yes
ok "another branch does not"             "$(on_branch feature/x)" no
running() { if CI_WAIT_DIR="$TMP" ci_wait_running "$1"; then echo yes; else echo no; fi; }
echo "$$" > "$TMP/live.pid"
sleep 0 & DEAD=$!
wait "$DEAD"
echo "$DEAD" > "$TMP/dead.pid"
echo "garbage" > "$TMP/garbage.pid"
ok "a live wait counts as running"       "$(running live)" yes
ok "a dead wait does not"                "$(running dead)" no
ok "a garbage lock does not"             "$(running garbage)" no
ok "no lock file does not"               "$(running missing)" no
rm -rf "$TMP"

[ "$FAILS" -eq 0 ] && echo "all passed" || { echo "$FAILS failed"; exit 1; }
