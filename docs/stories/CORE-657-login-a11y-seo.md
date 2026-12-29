# CORE-657: Login accessibility and SEO fixes from Lighthouse

Lighthouse flagged /login: the app version text under the badge had contrast 2.01 (needs 4.5), the "@" button in the
email field was a 20 px touch target, there was no meta description, and /robots.txt answered with index.html.

## Acceptance criteria

- AC1: The version label on /login reads at least 4.5:1 against the page behind it, in light and dark themes.
- AC2: The "@" insert button in the login email field is at least 24 x 24 px, and the field does not grow.
- AC3: The page has a meta description.
- AC4: /robots.txt is served as plain text (not the SPA's index.html) and allows crawling /login.

## Notes

- Target, measured not asserted: Lighthouse accessibility and SEO 100 on pwa-dev /login after deploy.
- The same "@" button class in the shared email field (`pwa-email-at-btn`) gets the same target size, so the two stay siblings.
