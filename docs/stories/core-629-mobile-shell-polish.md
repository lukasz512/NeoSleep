## Refined User Story: CORE-629 Mobile shell polish

**Classification**: bug/UX, phone layout only (shared AppShell + pwa AppLayout).
**Raw input**: "Scrolled on mobile the sheet gets square top corners, it should be narrower with more room left and right, and nothing blurs under the bottom menu." (Łukasz, 2026-12-18)

### As a rep on a phone, I want the app chrome to stay calm while I scroll so that the app feels finished.

### Acceptance Criteria
- [ ] On a phone, after scrolling the page down, both top corners of the content sheet stay rounded (a fixed corner mask sits under the app bar on each side).
- [ ] On a phone the content sheet keeps at least 16 px of desk on the left and on the right.
- [ ] On a phone a blur layer sits behind the floating bottom nav, so scrolled content is blurred under it instead of running sharp to the screen edge.
- [ ] On a phone the search, bell and avatar buttons in the app bar are each at least 44 px high and wide.
