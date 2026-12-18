#!/usr/bin/env bash
# Self-test for pre-tool-bash-guard.sh and pre-tool-migration-guard.sh (CORE-381).
# Usage: bash .claude/hooks/pre-tool-guards.test.sh
set -uo pipefail
DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
ROOT="$(cd "$DIR/../.." && pwd)"
FAILS=0
ok() { if [ "$2" = "$3" ]; then echo "  ok   $1"; else echo "  FAIL $1 (got '$2', want '$3')"; FAILS=$((FAILS + 1)); fi; }

verdict() { # $1 script, $2 stdin
  local out; out="$(printf '%s' "$2" | bash "$DIR/$1")"
  [ -z "$out" ] && { echo allow; return; }
  printf '%s' "$out" | jq -r '.hookSpecificOutput.permissionDecision'
}
bash_v() { verdict pre-tool-bash-guard.sh "$(jq -nc --arg c "$1" '{tool_input:{command:$c}}')"; }

echo "pre-tool-bash-guard.sh"
ok "commit --no-verify denied"            "$(bash_v 'git commit -m x --no-verify')" deny
ok "push --no-verify denied"              "$(bash_v 'git push --no-verify origin feat')" deny
ok "force push -f denied"                 "$(bash_v 'git push -f origin feat')" deny
ok "force push --force denied"            "$(bash_v 'git push --force origin feat')" deny
ok "force-with-lease denied"              "$(bash_v 'git push --force-with-lease origin feat')" deny
ok "+refspec force denied"                "$(bash_v 'git push origin +feat')" deny
ok "push origin dev denied"               "$(bash_v 'git push origin dev')" deny
ok "push HEAD:prod denied"                "$(bash_v 'git push origin HEAD:prod')" deny
ok "push HEAD:refs/heads/dev denied"      "$(bash_v 'git push origin HEAD:refs/heads/dev')" deny
ok "branch -D denied"                     "$(bash_v 'git branch -D old')" deny
ok "chained push to dev denied"           "$(bash_v 'git add . && git push origin dev')" deny
ok "normal push -u passes"                "$(bash_v 'git push -u origin worktree-core-381-hooks')" allow
ok "branch name containing dev passes"    "$(bash_v 'git push -u origin core-9-dev-tools')" allow
ok "branch -d passes"                     "$(bash_v 'git branch -d merged')" allow
ok "message mentioning flag passes"       "$(bash_v 'git commit -m "docs: never use --no-verify or git push -f"')" allow
ok "multi-line message passes"            "$(bash_v $'git commit -m "line one\nexplain --no-verify and git push -f"')" allow
ok "non-git command passes"               "$(bash_v 'pnpm test --force')" allow
ok "git fetch origin dev passes"          "$(bash_v 'git fetch origin dev')" allow

echo "pre-tool-migration-guard.sh"
mig_v() { verdict pre-tool-migration-guard.sh "$(jq -nc --arg f "$1" '{tool_input:{file_path:$f}}')"; }
EXISTING="$(git -C "$ROOT" ls-tree --name-only origin/dev apps/api/migrations/ | grep -E '/[0-9]+_.*\.sql$' | head -1)"
if [ -n "$EXISTING" ]; then
  ok "edit of a migration on dev denied"  "$(mig_v "$ROOT/$EXISTING")" deny
else
  echo "  skip no migration on origin/dev"
fi
ok "a brand-new migration passes"         "$(mig_v "$ROOT/apps/api/migrations/999999_brand_new.sql")" allow
ok "a non-migration file passes"          "$(mig_v "$ROOT/apps/api/src/index.ts")" allow

[ "$FAILS" -eq 0 ] && echo "all passed" || { echo "$FAILS failed"; exit 1; }
