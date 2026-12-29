#!/usr/bin/env bash
# UserPromptSubmit hook: a prompt that asks to build an app from a prototype/artifact gets the
# blueprint-build rules injected (CORE-771). Other prompts inject nothing.
set -uo pipefail
INPUT="$(cat)"
PROMPT="$(printf '%s' "$INPUT" | jq -r '.prompt // empty')"
printf '%s' "$PROMPT" | grep -Eiq '(zbuduj|buduj|build|stw[oó]rz|zr[oó]b).{0,60}(aplikacj|app|portal).{0,80}(artefakt|artifact|makiet|prototyp|prototype)|blueprint' || exit 0
MSG='Blueprint rules (CORE-771): build the whole app from the prototype in ONE thread, ONE ticket, ONE PR (commits per stage). Run /blueprint-build: 1) write docs/blueprints/<app>/manifest.json first (every prototype screen with a route and a status built|sample|later|todo); 2) shell first (app bar, tab bar from config, sky, glass kit); 3) every screen, sample data marked with the Demo chip; 4) `node infrastructure/scripts/blueprint-check.mjs` must pass (a PostToolUse hook runs it after edits, pre-push runs it too); 5) look at real WebKit screenshots of every screen before handover. Questions to the owner only as a short decision-form with pictures.'
jq -n --arg m "$MSG" '{hookSpecificOutput:{hookEventName:"UserPromptSubmit",additionalContext:$m}}'
