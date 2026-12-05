#!/bin/bash
# Start a new version by copying the latest one's model (not its outputs or node_modules).
# Usage: tools/new-version.sh short-name     e.g. tools/new-version.sh tree-detail
set -e
ROOT="$(cd "$(dirname "$0")/.." && pwd)"
NAME="${1:?usage: tools/new-version.sh short-name}"
cd "$ROOT/versions"
LAST="$(ls -d v[0-9][0-9][0-9]-* | sort | tail -1)"
N=$(( 10#${LAST:1:3} + 1 ))
NEW="$(printf 'v%03d-%s' "$N" "$NAME")"
mkdir -p "$NEW"
rsync -a --exclude node_modules "$LAST/model/" "$NEW/model/"
cat > "$NEW/version.json" <<JSON
{ "version": "$NEW", "parent": "$LAST", "created": "$(date +%Y-%m-%d)" }
JSON
printf '# %s\n\nParent: %s\n\n## What changed\n\n- \n\n## Still wrong\n\n- \n' "$NEW" "$LAST" > "$NEW/NOTES.md"
echo "created versions/$NEW. Run tools/build.sh to render it."
