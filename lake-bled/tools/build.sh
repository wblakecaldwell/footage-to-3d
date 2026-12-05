#!/bin/bash
# Build the viewer, render every preset, export the GLB and make comparisons for one version.
# Usage: tools/build.sh [version-dir]   (defaults to the latest version)
set -e
ROOT="$(cd "$(dirname "$0")/.." && pwd)"
LATEST="$ROOT/versions/$(ls "$ROOT/versions" | grep -E '^v[0-9]+$' | sort -V | tail -1)"
V="$(cd "${1:-$LATEST}" && pwd)"
cd "$V/model"
[ -d node_modules ] || npm install
node build.mjs
node render.mjs
"$ROOT/tools/compare.sh" "$V"
