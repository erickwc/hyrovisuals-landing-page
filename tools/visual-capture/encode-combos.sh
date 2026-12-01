#!/usr/bin/env bash
# Junta los cuadros de frames/combo-cN-<tema>/ (salen de comboFrames() en capture.ts, ya a 1240 × 540) en el video de
# cada combinación del inicio: webm (VP9) y mp4 (H.264, para navegadores sin VP9), a 30 cuadros por segundo.
# Uso: bash tools/visual-capture/encode-combos.sh [prefijo]   (ej. combo-c2 para solo la combinación 2)
set -euo pipefail
cd "$(dirname "$0")"
out=../../public/landing/traces
fps=59.375 # 150 pasos por compás a 95 BPM, como las grabaciones
for dir in frames/combo-*/; do
  name=$(basename "$dir")
  if [ -n "${1:-}" ] && [[ "$name" != "$1"* ]]; then continue; fi
  ffmpeg -v error -y -framerate $fps -i "$dir/%04d.png" -vf "fps=$fps/2" -c:v libvpx-vp9 -crf 38 -b:v 0 -row-mt 1 -cpu-used 2 -pix_fmt yuv420p -an "$out/$name.webm"
  ffmpeg -v error -y -framerate $fps -i "$dir/%04d.png" -vf "fps=$fps/2" -c:v libx264 -preset slow -crf 23 -pix_fmt yuv420p -movflags +faststart -an "$out/$name.mp4"
  echo "$name: $(du -k "$out/$name.webm" | cut -f1) KB webm, $(du -k "$out/$name.mp4" | cut -f1) KB mp4"
done
