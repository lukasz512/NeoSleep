#!/usr/bin/env bash
# PreToolUse hook (Bash): hard-blocks the git commands CLAUDE.md forbids (CORE-381 phase 2).
#
# Blocked: --no-verify, force push (-f / --force / --force-with-lease), pushing to dev or prod,
# and `git branch -D`. Quoted text (commit messages, echo) is stripped first, so a message that
# merely mentions a flag does not trip the guard. Łukasz can still run any of these himself.
set -uo pipefail

INPUT="$(cat)"
CMD="$(printf '%s' "$INPUT" | jq -r '.tool_input.command // empty')"
[ -z "$CMD" ] && exit 0

# Drop quoted strings (also across lines) so only real arguments remain.
BARE="$(printf '%s' "$CMD" | perl -0pe "s/'[^']*'//g; s/\"(?:[^\"\\\\]|\\\\.)*\"//g")"

deny() {
  jq -n --arg r "$1" '{hookSpecificOutput:{hookEventName:"PreToolUse",permissionDecision:"deny",permissionDecisionReason:("Blocked by the bash guard (CORE-381): " + $r)}}'
  exit 0
}

GIT='(^|[;&|[:space:]])git[[:space:]]+(-[^[:space:]]+[[:space:]]+)*'

if printf '%s' "$BARE" | grep -Eq "${GIT}(commit|push|merge|rebase|cherry-pick|am)\b[^;&|]*--no-verify"; then
  deny "--no-verify skips the Husky hooks. Fix what the hook reports instead."
fi

if printf '%s' "$BARE" | grep -Eq "${GIT}push\b"; then
  PUSH="$(printf '%s' "$BARE" | grep -Eo "git[[:space:]]+(-[^[:space:]]+[[:space:]]+)*push\b[^;&|]*" | head -1)"
  if printf '%s' "$PUSH" | grep -Eq '(^|[[:space:]])(-f|--force|--force-with-lease(=[^[:space:]]*)?|--force-if-includes)([[:space:]]|$)|[[:space:]]\+[^[:space:]]'; then
    deny "force-push is never allowed. Push a new commit instead."
  fi
  if printf '%s' "$PUSH" | grep -Eq '(^|[[:space:]:])(refs/heads/)?(dev|prod)([[:space:]]|$)'; then
    deny "never push to dev or prod. Push the feature branch; the PR goes to dev through pnpm pr:open and Łukasz merges it."
  fi
fi

if printf '%s' "$BARE" | grep -Eq "${GIT}branch\b[^;&|]*[[:space:]]-D\b"; then
  deny "git branch -D is not allowed. Use pnpm worktree:clean (it only removes merged branches)."
fi
exit 0
