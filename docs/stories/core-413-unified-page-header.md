## Refined User Story: One unified sticky page header for every main-menu module

**Classification**: feature
**Raw input**: Main-menu modules open with differently built titles. Make the title one template: sticky at the top on scroll, subtitle only at the top and folded away on scroll, title smaller on scroll (mainly on phones), hoisted so views only feed it. Decision D1: apply to all main-menu views, plus a compact bar on phones.

### As a rep, manager or admin, I want every main-menu module to open with the same header that stays in view and shrinks as I scroll so that I always know where I am and the page keeps its room on a phone.

### Stakeholder Notes
- User: all internal roles; consistent navigation, less chrome while scrolling long lists on phones.
- Client: no tenant impact beyond a more consistent product.
- Patient: no downstream patient effect.
- NeoCRM/Platform: one shared template in AppLayout; white-label tenants swap data only (nav config drives title and icon).
- Compliance: no early flags.

### Medical-Industry Trend Check
- n/a, internal UI change

### Acceptance Criteria (each one becomes a tagged test)
- [ ] AC1: A user scrolls a long list (Patients) → the page header stays stuck below the app bar and the list scrolls under it, also after navigating to another module.
- [ ] AC2: A user scrolls down → the subtitle folds away; back at the top it is shown again.
- [ ] AC3: A user scrolls down → the title and icon shrink (desktop 28 to 20 px, phone 24 to 17 px) and grow back at the top.
- [ ] AC4: A user opens Patients, Board or Documents → the title and icon come from the shared AppLayout header (nav-driven) and the view renders no title of its own.
- [ ] AC5: On a phone, once the page is scrolled, the stuck header keeps only the icon, the small title and the actions; Calendar keeps its own phone header.

### Open Questions
- none (D1 answered: apply to all views, plus compact bar on phones)

### Hand-off
→ `/dev feat unified-page-header`
