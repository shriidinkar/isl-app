#!/usr/bin/env bash
# Person 3: Normalize raw ISL sign video clips to web-ready MP4 (H.264, 30fps, 512x512, silent)
# Usage: ./scripts/normalize_clips.sh <raw_clips_dir> [output_clips_dir]
set -euo pipefail

IN_DIR="${1:-raw_clips}"
OUT_DIR="${2:-clips}"

if ! command -v ffmpeg >/dev/null 2>&1; then
  echo "Error: ffmpeg is required. Install ffmpeg and re-run." >&2
  exit 1
fi

mkdir -p "$OUT_DIR"

count=0
for src in "$IN_DIR"/*.{mp4,mov,avi,webm,mkv}; do
  [ -e "$src" ] || continue
  base="$(basename "$src")"
  stem="${base%.*}"
  out="$OUT_DIR/${stem}.mp4"

  ffmpeg -y -i "$src" \
    -an \
    -r 30 \
    -vf "scale=512:512:force_original_aspect_ratio=decrease,pad=512:512:(ow-iw)/2:(oh-ih)/2:color=#0f172a,setsar=1" \
    -c:v libx264 \
    -preset medium \
    -crf 23 \
    -pix_fmt yuv420p \
    -movflags +faststart \
    "$out"

  count=$((count + 1))
done

echo "Normalized $count clip(s) into $OUT_DIR"
