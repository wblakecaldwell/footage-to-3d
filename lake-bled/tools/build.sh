#!/bin/bash
# Build the viewer, render every preset, export the GLB and make comparisons for one version.
# Usage: tools/build.sh [version-dir]   (defaults to the latest version)
set -e
ROOT="$(cd "$(dirname "$0")/.." && pwd)"
# latest version built in code (photogrammetry versions such as v2 have their own pipeline, see their NOTES.md)
LATEST="$ROOT/versions/$(cd "$ROOT/versions" && for v in $(ls | grep -E '^v[0-9]+$' | sort -V); do [ -f "$v/model/build.mjs" ] && echo "$v"; done | tail -1)"
V="$(cd "${1:-$LATEST}" && pwd)"
cd "$V/model"
[ -d node_modules ] || npm install
node build.mjs
node render.mjs
"$ROOT/tools/compare.sh" "$V"
