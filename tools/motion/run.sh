#!/bin/sh
# ORBITAL motion: apply a kept formula to a video clip with the unchanged engine, settle still-area shimmer, keep the audio.
# usage: sh tools/motion/run.sh input.mp4 formula.json output.mp4 [--raw]   (--raw skips settling)
# Needs ffmpeg/ffprobe and node. Memory: about 3 x width x height x frames bytes per working file (fine for short clips).
set -e; IN=$1; FORM=$2; OUT=$3; HERE=$(cd "$(dirname "$0")" && pwd); T=$(mktemp -d)
W=$(ffprobe -v error -select_streams v:0 -show_entries stream=width -of csv=p=0 "$IN"); H=$(ffprobe -v error -select_streams v:0 -show_entries stream=height -of csv=p=0 "$IN")
R=$(ffprobe -v error -select_streams v:0 -show_entries stream=r_frame_rate -of csv=p=0 "$IN")
ffmpeg -v error -i "$IN" -f rawvideo -pix_fmt rgb24 "$T/src.rgb"; N=$(( $(stat -c%s "$T/src.rgb") / (W*H*3) ))
echo "$IN: ${W}x${H}, $N frames at $R fps"
node "$HERE/render.cjs" "$T/src.rgb" "$T/fin.rgb" $W $H $N "$FORM"
if [ "$4" = "--raw" ]; then F="$T/fin.rgb"; else node "$HERE/settle.cjs" "$T/src.rgb" "$T/fin.rgb" "$T/set.rgb" $W $H $N; F="$T/set.rgb"; fi
ffmpeg -v error -y -f rawvideo -pix_fmt rgb24 -s ${W}x${H} -r $R -i "$F" -i "$IN" -map 0:v -map 1:a? -c:v libx264 -preset veryfast -crf 17 -pix_fmt yuv420p -c:a copy "$OUT"
rm -rf "$T"; echo "wrote $OUT"
