#!/bin/bash
# Start the next version (v1, v2, v3, ...) by copying the latest one's model (not its outputs or node_modules).
# Usage: tools/new-version.sh [short-description]     e.g. tools/new-version.sh tree-detail
set -e
ROOT="$(cd "$(dirname "$0")/.." && pwd)"
NAME="${1:-}"
cd "$ROOT/versions"
LAST="$(ls | grep -E '^v[0-9]+$' | sort -V | tail -1)"
NEW="v$(( ${LAST#v} + 1 ))"
mkdir -p "$NEW"
rsync -a --exclude node_modules "$LAST/model/" "$NEW/model/"
cat > "$NEW/version.json" <<JSON
{ "version": "$NEW", "name": "$NAME", "parent": "$LAST", "created": "$(date +%Y-%m-%d)" }
JSON
printf '# %s%s\n\nParent: %s\n\n## What changed\n\n- \n\n## Still wrong\n\n- \n' "$NEW" "${NAME:+ ($NAME)}" "$LAST" > "$NEW/NOTES.md"
echo "created versions/$NEW. Run tools/build.sh to render it."
