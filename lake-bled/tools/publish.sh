#!/bin/bash
# Copy a version's built viewer next to its source so GitHub Pages can serve it
# at <site>/footage-to-3d/lake-bled/versions/<version>/  (index.html)
# Usage: tools/publish.sh [version-dir]   (defaults to the latest version)
set -e
ROOT="$(cd "$(dirname "$0")/.." && pwd)"
# latest version built in code (photogrammetry versions such as v2 have their own pipeline, see their NOTES.md)
LATEST="$ROOT/versions/$(cd "$ROOT/versions" && for v in $(ls | grep -E '^v[0-9]+$' | sort -V); do [ -f "$v/model/build.mjs" ] && echo "$v"; done | tail -1)"
V="$(cd "${1:-$LATEST}" && pwd)"
[ -f "$V/out/island-viewer.html" ] || { echo "no out/island-viewer.html in $V; run tools/build.sh first"; exit 1; }
cp "$V/out/island-viewer.html" "$V/index.html"
mkdir -p "$V/preview"
for f in hero quay_side tower_close; do
  [ -f "$V/out/renders/$f.png" ] && sips -s format jpeg -s formatOptions 82 -Z 1600 "$V/out/renders/$f.png" --out "$V/preview/$f.jpg" >/dev/null
done
[ -f "$V/out/compare/all_comparisons.jpg" ] && cp "$V/out/compare/all_comparisons.jpg" "$V/preview/"

# share image for link previews (iMessage, Slack, etc.): images/vN-hero.jpg if present, else the hero render
VNAME="$(basename "$V")"; VNUM="${VNAME%%-*}"
SRC="$ROOT/images/$VNUM-hero.jpg"; [ -f "$SRC" ] || SRC="$V/out/renders/hero.png"
sips -s format jpeg -s formatOptions 85 -Z 1200 "$SRC" --out "$V/preview/share.jpg" >/dev/null

# Open Graph / Twitter tags so the shared link shows a title, description and image
SITE_BASE="https://blakecaldwell.net/footage-to-3d/lake-bled/versions/$VNAME"
TITLE="Lake Bled, Slovenia: 3D model ($VNUM)"
DESC="The island and its church, modelled in 3D using only a drone fly-by video as reference. Drag to orbit."
python3 - "$V/index.html" "$TITLE" "$DESC" "$SITE_BASE" <<'PY'
import sys, re, html
path, title, desc, base = sys.argv[1:]
t, d = html.escape(title, quote=True), html.escape(desc, quote=True)
tags = (f'<title>{t}</title>\n'
        f'<meta name="description" content="{d}">\n'
        f'<meta property="og:type" content="website">\n'
        f'<meta property="og:title" content="{t}">\n'
        f'<meta property="og:description" content="{d}">\n'
        f'<meta property="og:url" content="{base}/">\n'
        f'<meta property="og:image" content="{base}/preview/share.jpg">\n'
        f'<meta property="og:image:width" content="1200">\n'
        f'<meta property="og:image:height" content="800">\n'
        f'<meta name="twitter:card" content="summary_large_image">\n'
        f'<meta name="twitter:image" content="{base}/preview/share.jpg">')
s = open(path, encoding='utf-8').read()
s = re.sub(r'<title>.*?</title>', lambda m: tags, s, count=1)
open(path, 'w', encoding='utf-8').write(s)
PY
echo "published $(basename "$V"): index.html + preview/ (commit and push to update the site)"
