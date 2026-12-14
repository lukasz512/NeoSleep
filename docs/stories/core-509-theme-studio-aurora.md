# CORE-509 Theme studio v2: Aurora look, secondary, roundness and intensity visible

Follows CORE-449 (v1). Łukasz picked "B Aurora Glass, with a light variant" from the round-4 proposals.

## Story
As an admin I pick a ready-made theme such as Aurora, and the secondary color, roundness and intensity visibly change the whole app, in light and dark.

## Acceptance criteria
- AC1 Picking the Aurora preset and saving makes the page behind the glass content sheet glow in the primary and secondary colors, and the choice survives a reload.
- AC2 The light variant works too: in light mode the backdrop is pale, and the secondary shown as text stays readable (4.5:1 on white).
- AC3 The secondary color is visible: avatars of doctors and users, links in the content and progress bars use it.
- AC4 Roundness changes the content sheet, inputs and buttons (a square setting squares the buttons, the default keeps them pills).
- AC5 Intensity changes the strength of the aurora glow as well as the primary's saturation.
- AC6 The preset gallery shows each preset as a small preview of its own look, and a theme saved before this ticket (no look) still loads as plain.
