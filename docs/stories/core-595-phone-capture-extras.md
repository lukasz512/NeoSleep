# CORE-595: a phone ticket survives a closed dialog and says where it was filed

Decision round core-584-r1, P2, P3, P7 (docs/foundation/core-584-phone-task-flow.md).

## Acceptance criteria

- AC1: Text typed in the New item dialog is kept on the device; opening the dialog again brings it back with a "Restored" notice and a Discard button, and creating the ticket removes it.
- AC2: `/platform/board?new=1` (the home-screen shortcut in the manifest) opens the New item dialog and drops the parameter from the URL.
- AC3: A new ticket's Problem ends with one quoted line: app version, the screen the admin came from, the device and the viewport.
- AC4: Several screenshots can be queued on a new ticket, and each can be drawn on (red pen, clear, save); the marked-up PNG replaces the queued file.
