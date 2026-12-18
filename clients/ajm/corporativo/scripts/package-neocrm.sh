#!/usr/bin/env bash
# Build the neoCRM product page for alfredjan.com/neoCRM (CORE-537) into dist-godaddy-neocrm/, to be
# deployed to the alfredjan.com document root (workflow deploy-neocrm-alfredjan.yml) or uploaded by hand.
#
#   bash clients/ajm/corporativo/scripts/package-neocrm.sh
#
# Two trees come out, each deployed to the document root on its own: page/neoCRM/ (the page) and
# alias/neocrm/ (a 301 to it, because Linux paths are case-sensitive and the link may be typed in lower
# case). They are kept apart because macOS, case-insensitive, would merge neoCRM and neocrm. The page keeps its Spanish default; ?lang=en switches it.
set -euo pipefail

APP="$(cd "$(dirname "$0")/.." && pwd)"
OUT="$APP/dist-godaddy-neocrm"
TMP="$APP/.neocrm-build"
rm -rf "$OUT" "$TMP"

cd "$APP"
VITE_ONLY=neocrm VITE_PATH_ROUTING=off VITE_DEFAULT_LOCALE=es \
  npx vite build --base /neoCRM/ --outDir "$TMP" --emptyOutDir

PAGE="$OUT/page/neoCRM"
ALIAS="$OUT/alias/neocrm"
mkdir -p "$PAGE" "$ALIAS"
# the entry builds to neocrm/index.html; the page itself lives at the folder root
mv "$TMP/neocrm/index.html" "$PAGE/index.html"
mv "$TMP/assets" "$PAGE/assets"
rm -rf "$TMP"

# the page's own rules (HTTPS behind Cloudflare, caching), based at /neoCRM/
sed 's|^  RewriteBase /$|  RewriteBase /neoCRM/|' public/.htaccess > "$PAGE/.htaccess"

# lower-case alias: /neocrm -> /neoCRM/ (keeps ?lang=en and the role/sector link parameters)
cat > "$ALIAS/.htaccess" <<'HT'
Options -Indexes
<IfModule mod_rewrite.c>
  RewriteEngine On
  RewriteRule ^ /neoCRM/ [L,R=301,QSA]
</IfModule>
HT
cat > "$ALIAS/index.html" <<'HT'
<!doctype html><meta charset="utf-8"><meta http-equiv="refresh" content="0;url=/neoCRM/"><a href="/neoCRM/">neoCRM</a>
HT

du -sh "$OUT"
