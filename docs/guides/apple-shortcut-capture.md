# Apple Shortcut: ticket from a screenshot (CORE-589)

A phone token can only create tickets. It cannot read, list, edit or comment.

1. neoCRM > Board > Tokens: type a name, tick "Phone Shortcut token (create only)", create. Copy the token now; it is shown once.
2. Shortcuts app > + > name it `neoCRM`; in its settings turn on "Show in Share Sheet" for Images.
3. Add "Ask for Input" (Text), prompt "What is wrong?" (dictation works).
4. Add "Get Contents of URL": URL `<api>/api/v1/work-capture`, method POST, Request Body Form.
   - `text` = Provided Input
   - `file` = Shortcut Input
   - `team` = CORE (optional, default CORE)
   - Header `X-Capture-Token` = the token
5. Screenshot > Share > neoCRM. The ticket lands in Backlog with the label `phone` and the image attached.

Limits: 30 captures per 15 minutes per IP; images and PDFs only. Revoke the token in the same dialog and the Shortcut stops at once.
The dev board is read-only (503); capture works on the live board only.
