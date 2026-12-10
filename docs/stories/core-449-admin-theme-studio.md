## Refined User Story: Admin can try other app colors

**Classification**: UI feature with a small API addition. Test-only for now: one tenant admin tries a look. No clinical data, no new table.
**Users**: the tenant admin. Everyone else just sees the colors.
**Raw input**: "As admin I want to change primary and secondary colors, a small module in the admin area to play with, show 3 proposals." Łukasz chose proposal C: ready-made theme, then fine tune (2026-12-10).

### Decisions
- Presets: NeoSleep (default), Ocean, Plum, Sunset, Forest, Graphite.
- Fine tune: primary, secondary, roundness (0 to 24 px), intensity (40 to 100 %).
- Text on buttons is chosen automatically (white or black), always at least 4.5:1.
- Saved in `app_config.metadata.theme`. Empty means the app's own teal. The old `primary_color` columns are not used: they fall back to a generic blue and would repaint tenants that chose nothing.
- Reached from the account menu, admin only. Changes repaint the whole app live; leaving without saving puts the stored look back.

### Acceptance Criteria
- [ ] AC1: an admin's saved theme comes back on the next load of the config, and the app is painted with it after a reload.
- [ ] AC2: Reset removes the theme and the app goes back to NeoSleep teal.
- [ ] AC3: only an admin can change the theme (every other role gets 403), and only an admin sees the menu entry.
- [ ] AC4: a primary that is not #rrggbb, a knob out of range, or a primary too light to read on white is refused.
- [ ] AC5: the text color on primary and secondary is always readable (4.5:1), whatever colors are picked.

### Out of scope
- Per-user themes, logo upload, fonts, other tenants.
