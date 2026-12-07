## Refined User Story: Login orbs are one fixed composition, and the search intro plays later

**Classification**: polish of the login backdrop (NEO-103) and the search-icon intro (CORE-351).
**Users**: every rep and admin who logs in. No tenant, patient or compliance impact; motion stays off under reduced motion.

### Acceptance Criteria
- [ ] AC1: the login backdrop shows three overlapping orbs in a fixed composition (big, medium, small); the medium and small ones follow the pointer. The boot splash paints the same big and medium geometry.
- [ ] AC2: on login the orbs still grow, come at the viewer and dissolve, then the app shell fades up.
- [ ] AC3: the search-icon sparkle intro starts about 2 s after the shell opens, plays once per login session, and not under reduced motion.

### Out of scope
- The sparkle intro itself and the idle breath (CORE-351).
