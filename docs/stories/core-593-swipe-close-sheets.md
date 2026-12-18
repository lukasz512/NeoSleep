# CORE-593: Swipe down closes bottom sheets on phones

Decision round core-584-r1 (P15), see core-584-phone-task-flow.md. On a phone a bottom sheet (patient QR,
new item, filters, date picker, video, comments) closed only with a button.

## Acceptance criteria

- AC1: On a phone, dragging a bottom sheet down from its header past a threshold closes it; a short drag snaps back.
- AC2: Dragging inside the content scrolls; it does not close the sheet.
- AC3: A sheet with unsaved input asks before closing (or does not close by drag), and nothing typed is lost.
- AC4: Desktop dialogs are unchanged; reduced motion is respected.

## Notes

- One directive, `vSheetDrag` (packages/ui), used by AppFormDialog and each VBottomSheet.
- Persistent or non-closable sheets (order wizard, install card) do not drag.
