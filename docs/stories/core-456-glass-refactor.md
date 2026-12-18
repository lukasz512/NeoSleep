## Refined User Story: One soft glass material, rim-driven, with table rules that draw in

**Classification**: UI polish (CSS tokens, no data, no API). Ticket CORE-456.
**Raw input**: "The shadow under the main card ends ugly, top and bottom. Orange/violet are too strong, 10% max. The glass should come from the rounded corners. Refactor every card, the notification centre, the avatar menu, context menus and tables. Table th/td borders should animate on load." (Łukasz, 2026-12-11)

### Decisions
1. Sheet shadow dies inside the 12px desk margin and has no upward reach, so the app bar and screen edge never cut it.
2. Backdrop washes are at most 10% alpha.
3. Glass edge = corner light (lit top-left, soft bottom-right) in one token, shared by every surface.
4. Table header is glass; th/td rules are drawn lines that animate in on load. Search bar untouched. Filter look is CORE-457.

### Acceptance Criteria
- [ ] AC1: The sheet shadow stays inside the 12px margin and never reaches upward.
- [ ] AC2: Every backdrop wash is at most 10% strong.
- [ ] AC3: Sheet, cards and popovers share the corner-light rim.
- [ ] AC4: Table header is glass and th/td rules draw in on load; reduced motion turns it off.
