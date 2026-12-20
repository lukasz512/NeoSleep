# CORE-655: Long immutable cache for hashed build assets

Lighthouse (login page) found hashed assets served with a 4 h cache TTL (Cloudflare default), so a returning
visitor re-validates 70 requests. Vite names every file under `/assets/` with a content hash, so it can
never change: it may be cached for a year.

## Acceptance criteria

- AC1: A hashed file under `/assets/` (js, css, fonts, images) is served `public, max-age=31536000, immutable`.
- AC2: `index.html`, `sw.js`, `registerSW.js`, `manifest.webmanifest` and `version.json` keep `no-cache, must-revalidate`.
- AC3: A file outside `/assets/`, or inside it without a content hash, never gets the immutable header.
- AC4: Every file in a real build's `/assets/` is either matched by the immutable rule or listed as deliberately unhashed (the rule can't silently miss a build output).

## Notes

- Apache `.htaccess` `<If>` block in `apps/pwa/public/.htaccess` (the host is GoDaddy via FTP); no Cloudflare dashboard step.
- A missing asset is still a real 404 (existing rewrite), which is not cached as immutable (Header set only applies to successful responses via `Header always` is NOT used).
