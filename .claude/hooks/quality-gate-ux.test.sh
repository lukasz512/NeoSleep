#!/usr/bin/env bash
# Self-test for the uxReview check in quality-gate.sh (CORE-377 AC2): a pushed branch that changes
# a .vue file is blocked until its marker carries a uxReview verdict. Runs the real hook in a
# throwaway git repo (bare "origin" with a dev branch), no mocks.
# Usage: bash .claude/hooks/quality-gate-ux.test.sh
set -uo pipefail
HERE="$(cd "$(dirname "${BASH_SOURCE[0]}")/../.." && pwd)"
TMP="$(mktemp -d)"
trap 'rm -rf "$TMP"' EXIT
FAILS=0
ok() { if [ "$2" = "$3" ]; then echo "  ok   $1"; else echo "  FAIL $1 (got '$2', want '$3')"; FAILS=$((FAILS + 1)); fi; }

git init -q --bare "$TMP/origin.git"
git init -q -b dev "$TMP/repo"
cd "$TMP/repo" || exit 1
git config user.email t@example.com
git config user.name t
mkdir -p .claude/local/artifacts apps/pwa/src
cp -R "$HERE/.claude/hooks" .claude/hooks
cp "$HERE/.claude/ticket-teams" .claude/ticket-teams
echo base >README.md
git add -A && git commit -qm base
git remote add origin "$TMP/origin.git"
git push -q origin dev
git checkout -q -b worktree-core-9999-ux-gate
echo '<template><div /></template>' >apps/pwa/src/Thing.vue
git add -A && git commit -qm "ui change"
git push -q -u origin worktree-core-9999-ux-gate

marker=.claude/local/artifacts/CORE-9999.json
write_marker() {
  jq -n --arg ux "$1" --arg mob "${2-Phone 390 px screenshot: rows stack, no sideways scroll.}" '{url:"https://claude.ai/artifact/x", sections:["summary","run-locally","qa-checklist"],
    prUrl:"https://github.com/o/r/compare/dev...b", visualComparison:"mockup", mobileComparison:$mob, uxReview:$ux}' >"$marker"
}
run_gate() { bash .claude/hooks/quality-gate.sh </dev/null 2>/dev/null; }

echo "@CORE-377 AC2 uxReview gate"
write_marker ""
ok "UI change without uxReview is blocked" "$(run_gate | jq -r '.reason' | grep -c "uxReview")" 1
write_marker "too short"
ok "a verdict under 20 chars is blocked" "$(run_gate | jq -r '.reason' | grep -c "uxReview")" 1
write_marker "Checked against sibling confirm dialogs: Cancel grey, destructive red."
ok "a real verdict passes the uxReview check" "$(run_gate | jq -r '.reason // ""' | grep -c "uxReview")" 0

echo "@CORE-670 AC8 mobileComparison gate"
write_marker "Checked against sibling confirm dialogs: Cancel grey, destructive red." ""
ok "UI change without a phone view is blocked" "$(run_gate | jq -r '.reason' | grep -c "mobileComparison")" 1
write_marker "Checked against sibling confirm dialogs: Cancel grey, destructive red."
ok "a phone screenshot note passes" "$(run_gate | jq -r '.reason // ""' | grep -c "mobileComparison")" 0

[ "$FAILS" -eq 0 ] && echo "all ok" || { echo "$FAILS failed"; exit 1; }
