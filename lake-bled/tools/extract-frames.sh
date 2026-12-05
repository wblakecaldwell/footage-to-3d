#!/bin/bash
# Re-extract reference stills from the video into source/frames (one every N seconds, default 5).
set -e
ROOT="$(cd "$(dirname "$0")/.." && pwd)"
STEP="${1:-5}"
mkdir -p "$ROOT/source/frames"
ffmpeg -v error -y -i "$ROOT/source/bled-fly-by.mp4" -vf "fps=1/$STEP,scale=960:-1" -q:v 3 "$ROOT/source/frames/f_%03d.jpg"
ls "$ROOT/source/frames" | wc -l
