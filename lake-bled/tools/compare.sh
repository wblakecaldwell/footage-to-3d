#!/bin/bash
# Side-by-side images: video frame (left) vs render (right), for every preset that maps to a moment in the video.
# Usage: tools/compare.sh [version-dir]   (defaults to the latest version)
set -e
ROOT="$(cd "$(dirname "$0")/.." && pwd)"
# latest version built in code (photogrammetry versions such as v2 have their own pipeline, see their NOTES.md)
LATEST="$ROOT/versions/$(cd "$ROOT/versions" && for v in $(ls | grep -E '^v[0-9]+$' | sort -V); do [ -f "$v/model/build.mjs" ] && echo "$v"; done | tail -1)"
V="$(cd "${1:-$LATEST}" && pwd)"
VIDEO="$ROOT/source/bled-fly-by.mp4"
R="$V/out/renders"; C="$V/out/compare"
mkdir -p "$C"
# preset name -> timestamp (seconds) in the video
PAIRS="quay_side:7 lawn_path:140 residence:212 along_axis:238"
list=()
for p in $PAIRS; do
  name="${p%%:*}"; t="${p##*:}"
  [ -f "$R/$name.png" ] || continue
  ffmpeg -v error -y -ss "$t" -i "$VIDEO" -i "$R/$name.png" \
    -filter_complex "[0]scale=960:540[a];[1]scale=960:540[b];[a][b]hstack" -frames:v 1 "$C/$name.jpg"
  list+=(-i "$C/$name.jpg")
done
n=$(( ${#list[@]} / 2 ))
[ "$n" -gt 1 ] && ffmpeg -v error -y "${list[@]}" -filter_complex "vstack=inputs=$n" "$C/all_comparisons.jpg"
echo "comparisons in $C"
