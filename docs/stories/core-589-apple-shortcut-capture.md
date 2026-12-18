# CORE-589: Apple Shortcut creates a board ticket from the phone

Decision round core-584-r1 (D2 = yes, P4), see docs/foundation/core-584-phone-task-flow.md. iOS web apps are not in the
share sheet, so a screenshot needed many taps to become a ticket. An Apple Shortcut posts the text and the screenshot to
one create-only endpoint with its own token.

## Acceptance criteria

- AC1: A platform admin issues a phone token on the board; the plaintext is shown once and the list marks it as a phone token.
- AC2: The Shortcut posts a note with a screenshot (multipart) to `/api/v1/work-capture` with `X-Capture-Token`; a Backlog ticket with the `phone` label and the image attached is there after a reload.
- AC3: The token cannot read, list, edit or comment: every other board route answers 401 to it, and a session token does not work on the capture endpoint.
- AC4: A revoked token stops working at once, and the endpoint answers 429 after 30 captures in 15 minutes.
- AC5: The tokens dialog on a phone shows the Shortcut setup steps with the endpoint address and the header name to copy, in en, pl and mx.

## Notes

- Token scope is a column on `platform.work_session_token` (`session` or `capture`); `touchSessionToken` only accepts `session`.
- The capture route lives outside `/platform/work`, so the board's own actor middleware never sees the token.
- The first line of the note becomes the title (120 characters), the whole note the Problem text; a team may be named (default CORE).
- Setup guide: docs/guides/apple-shortcut-capture.md.
