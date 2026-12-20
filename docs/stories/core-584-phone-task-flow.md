# CORE-584: phone task flow batch (umbrella)

One branch for the phone task flow tickets of decision round core-584-r1 (docs/foundation/core-584-phone-task-flow.md).
Each sub-ticket keeps its own story with its own acceptance criteria: core-589 (Apple Shortcut), core-590 (video),
core-594 (motion), core-595 (draft, shortcut, context). This story is the branch-level path the branch gate reads.

## Acceptance criteria

- AC1: An admin on a phone can capture a ticket without opening the board: the Shortcut posts text with a create-only token and it lands in Backlog.
- AC2: A screen recording up to 100 MB attaches to a ticket, is deleted when the ticket closes, and its frames are kept 30 days.
- AC3: A ticket typed on the phone survives a closed dialog, opens from the home-screen shortcut and carries its context line.
- AC4: The boot animation is under one second and is skipped on a quick reload.
- AC5: On a phone, a queued screenshot can be drawn on and saved, and a Needs Review card opens its artifact with a big button.
