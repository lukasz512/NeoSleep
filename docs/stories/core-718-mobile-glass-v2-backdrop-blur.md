## Refined User Story: CORE-718 Mobile glass v2, real backdrop blur under the scrolled header card

**Classification**: UX, phone layout (pwa AppLayout). Follow-up to CORE-663; CORE-719..721 build on it.
**Raw input**: the scrolled header card's backdrop-filter does nothing because the sheet (`.layout-main__inner`) is itself a backdrop root. (Łukasz, 2026-12-27)

### As a rep on a phone, I want rows that scroll under the header card to blur, not just fade, so the glass looks real.

### Acceptance Criteria
- [ ] AC1: The content sheet has no backdrop-filter of its own, so it is not a backdrop root; its blur of the desk lives on its ::before layer.
- [ ] AC2: On a phone the scrolled header card has a real backdrop-filter that blurs the rows under it, in light and dark.
- [ ] AC3: Without backdrop-filter support the card falls back to a nearly solid tint (`@supports not`).
- [ ] AC4: With prefers-reduced-transparency the card and sheet drop their blur and the card turns solid.

### Decided without asking (test proves it)
- Chromium already blurred in the old layout (control screenshot with the card's filter off shows sharp rows); the fix targets WebKit, which does not blur inside a backdrop root. Playwright's WebKit cannot render backdrop-filter in screenshots at all, so WebKit is covered by the structural tests (AC1, AC3, AC4), not pixels.
