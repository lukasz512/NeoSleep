# CORE-732: Login screen has no white squares on pull-down

On a phone, pulling the login screen down shows white squares because the page behind the layout is white. The version line inside the card follows after the look is picked (AC added then).

## Acceptance criteria

- AC2: The login card shows the app version at its bottom as flat embossed text (no label, plate or background), in prod too.

- AC1: On the login screen at phone width, the page ground behind the layout has the layout's color (light and dark) and the bounce is off, so a pull-down shows no white. Leaving the login screen gives the app its own ground back.

## Notes

- Decided by default: the ground follows the theme store, so switching to dark repaints it.
