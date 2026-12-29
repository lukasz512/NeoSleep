#!/usr/bin/env bash
# Self-test for post-edit-blueprint.sh and prompt-submit-blueprint.sh (CORE-771).
set -uo pipefail
DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
REPO="$(cd "$DIR/../.." && pwd)"
FAILS=0
ok() { if [ "$2" = "$3" ]; then echo "  ok   $1"; else echo "  FAIL $1 (got '$2', want '$3')"; FAILS=$((FAILS + 1)); fi; }

echo "prompt-submit-blueprint.sh"
inj() { printf '{"prompt":"%s"}' "$1" | bash "$DIR/prompt-submit-blueprint.sh" | jq -r '.hookSpecificOutput.additionalContext // empty' | head -c 9; }
ok "build app from artifact injects"   "$(inj 'zbuduj aplikacje pacjenta na podstawie tego artefaktu')" "Blueprint"
ok "english phrasing injects"          "$(inj 'build an app from this prototype')" "Blueprint"
ok "unrelated prompt is silent"        "$(inj 'fix the login bug')" ""

echo "post-edit-blueprint.sh"
out() { printf '{"tool_input":{"file_path":"%s"}}' "$1" | bash "$DIR/post-edit-blueprint.sh"; }
ok "unrelated file is silent"          "$(out "$REPO/README.md")" ""
ok "governed file with a green check is silent" "$(out "$REPO/apps/pwa/src/router/routes.ts")" ""
TMP="$(mktemp -d)"; trap 'rm -rf "$TMP"' EXIT
git -C "$TMP" init -q
mkdir -p "$TMP/infrastructure/scripts" "$TMP/docs/blueprints/x" "$TMP/apps/pwa/src/views"
cp "$REPO/infrastructure/scripts/blueprint-check.mjs" "$TMP/infrastructure/scripts/"
echo '{"screens":[{"id":"a","route":"/p/a","status":"todo"}]}' > "$TMP/docs/blueprints/x/manifest.json"
RED="$(out "$TMP/apps/pwa/src/views/PatientAView.vue" | jq -r '.hookSpecificOutput.additionalContext' | head -c 22)"
ok "a failing check is handed back to Claude" "$RED" "Blueprint check failed"
if [ "$FAILS" -gt 0 ]; then echo "$FAILS failed"; exit 1; fi
echo "all passed"
