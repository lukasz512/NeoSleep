#!/usr/bin/env bash
# Self-test for pre-tool-artifact-guard.sh (CORE-379).
# Usage: bash .claude/hooks/pre-tool-artifact-guard.test.sh
set -uo pipefail
DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
TMP="$(mktemp -d)"
trap 'rm -rf "$TMP"' EXIT
FAILS=0
ok() { if [ "$2" = "$3" ]; then echo "  ok   $1"; else echo "  FAIL $1 (got '$2', want '$3')"; FAILS=$((FAILS + 1)); fi; }

verdict() {
  local out; out="$(printf '%s' "$1" | bash "$DIR/pre-tool-artifact-guard.sh")"
  [ -z "$out" ] && { echo allow; return; }
  printf '%s' "$out" | jq -r '.hookSpecificOutput.permissionDecision'
}

printf '<title>Hand made</title><style>:root{--accent:#0aa}</style>' > "$TMP/raw.html"
printf '<!-- built-by: skill-template -->\n<title>Real</title>' > "$TMP/built.html"

echo "pre-tool-artifact-guard.sh"
pub() { jq -nc --arg f "$1" '{tool_input:{file_path:$f}}'; }
ok "a hand-written page is denied"        "$(verdict "$(pub "$TMP/raw.html")")" deny
ok "a missing file is denied"             "$(verdict "$(pub "$TMP/none.html")")" deny
ok "a template-built page passes"         "$(verdict "$(pub "$TMP/built.html")")" allow
ok "a read passes"                        "$(verdict '{"tool_input":{"action":"read","url":"https://claude.ai/artifact/x"}}')" allow
ok "an asset upload passes"               "$(verdict "$(jq -nc --arg f "$TMP/raw.html" '{tool_input:{file_path:$f,asset:true,url:"u"}}')")" allow
ok "a typed artifact create passes"       "$(verdict '{"tool_input":{"type_url":"https://claude.ai/artifact/t","title":"x"}}')" allow
# CORE-431: filling a typed artifact (Slides) publishes data files, not a page.
printf '{"v":5,"order":["cover"]}' > "$TMP/deck.json"
printf '# Hand made' > "$TMP/raw.md"
fill() { jq -nc --arg f "$1" '{tool_input:{url:"https://claude.ai/artifact/d",root:"r",file_path:$f}}'; }
ok "a typed artifact's deck.json passes"  "$(verdict "$(fill "$TMP/deck.json")")" allow
ok "a hand-written .html to a url is denied" "$(verdict "$(fill "$TMP/raw.html")")" deny
ok "a hand-written .md page is denied"    "$(verdict "$(pub "$TMP/raw.md")")" deny

for t in ship-artifact/template.html ship-artifact/index-template.html decision-form/template.html; do
  ok "$t carries the marker" "$(head -c 4096 "$DIR/../skills/$t" | grep -c 'built-by: skill-template')" 1
done

[ "$FAILS" -eq 0 ] && echo "all passed" || { echo "$FAILS failed"; exit 1; }
