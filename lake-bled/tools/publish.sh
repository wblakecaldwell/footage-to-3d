#!/bin/bash
# Copy a version's built viewer next to its source so GitHub Pages can serve it
# at <site>/footage-to-3d/lake-bled/versions/<version>/viewer.html
# Usage: tools/publish.sh [version-dir]   (defaults to the latest version)
set -e
ROOT="$(cd "$(dirname "$0")/.." && pwd)"
LATEST="$ROOT/versions/$(ls "$ROOT/versions" | grep -E '^v[0-9]{3}-' | sort | tail -1)"
V="$(cd "${1:-$LATEST}" && pwd)"
[ -f "$V/out/island-viewer.html" ] || { echo "no out/island-viewer.html in $V; run tools/build.sh first"; exit 1; }
cp "$V/out/island-viewer.html" "$V/viewer.html"
mkdir -p "$V/preview"
for f in hero quay_side tower_close; do
  [ -f "$V/out/renders/$f.png" ] && sips -s format jpeg -s formatOptions 82 -Z 1600 "$V/out/renders/$f.png" --out "$V/preview/$f.jpg" >/dev/null
done
[ -f "$V/out/compare/all_comparisons.jpg" ] && cp "$V/out/compare/all_comparisons.jpg" "$V/preview/"
echo "published $(basename "$V"): viewer.html + preview/ (commit and push to update the site)"
