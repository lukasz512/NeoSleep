## CORE-380 One shared context menu that stands out from the page

### As a user of the rep app, I want every context menu to look the same and be clearly visible on any theme, so that I can read and tap its actions.

### Acceptance Criteria
- [ ] AC1: In the light and dark theme an open menu has a border, shadow and a surface lifted from the page, and its icons sit 16px from the label.
- [ ] AC2: Every action menu is built from the one AppMenu component; a raw VMenu outside the documented allowlist fails the build.
- [ ] AC3: On the Resources page the document tile menu opens with that look (real app, real API).
