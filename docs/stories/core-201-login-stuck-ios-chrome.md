## Refined User Story: the login card never hangs behind the intro on iPhone Chrome (CORE-201)

**Classification**: bug fix. Chrome on iOS (WebKit) can leave a finite intro animation unfinished, so the boot splash never lifts and the login card never appears.

### As a rep opening the app in Chrome on an iPhone, I want the login card to appear even when an intro animation never finishes, so I can always sign in.

### Context
- The boot splash waits for its finite animations (`whenSplashLifts`); the login backdrop waits for `whenEntered`. Either promise can stay pending forever on iOS Chrome.
- Fix: both waits are capped by a timeout, and the backdrop case is reported to `/diagnostics`.

### Acceptance Criteria
- [ ] The boot splash lifts after at most 3 s even when an intro animation never finishes.
- [ ] The login card shows anyway, and the stall is reported, when the backdrop intro never finishes.
- [ ] A rep opens /login, sees the card and signs in against the real API.
