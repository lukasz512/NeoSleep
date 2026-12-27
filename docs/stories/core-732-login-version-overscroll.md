# CORE-732: Login screen has no white squares on pull-down

On a phone, pulling the login screen down shows white squares because the page behind the layout is white. The version line stays where it is, under the PWA badge (the owner prefers it there).

## Acceptance criteria


- AC1: On the login screen at phone width, the page ground behind the layout has the layout's color (light and dark) and the bounce is off, so a pull-down shows no white. Leaving the login screen gives the app its own ground back.

## Notes

- Decided by default: the ground follows the theme store, so switching to dark repaints it.
