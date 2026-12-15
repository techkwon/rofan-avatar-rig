#!/bin/sh
# Run from the project root after downloading the 660-frame rotation.
set -eu
src=${1:-Reverie-Structure.h264}
out=${2:-Reverie-Structure-preview.mp4}
ffmpeg -hide_banner -loglevel error -n -r 30 -i "$src" -i deliverables/Reverie-Waltz.wav \
  -filter_complex '[1:a]asplit=2[prince][duke];
  [prince]atrim=0:11.84,asetpts=PTS-STARTPTS,atempo=1.055,apad,atrim=0:11.20,afade=t=out:st=10.46:d=0.74[p];
  [duke]atrim=44.47:55,asetpts=PTS-STARTPTS,atempo=0.935,apad,atrim=0:11.18,afade=t=in:st=0:d=0.27,afade=t=out:st=10.57:d=0.61[d];
  [p][d]acrossfade=d=0.38:c1=qsin:c2=qsin,volume=-2dB[out]' \
  -map 0:v -map '[out]' -c:v copy -bsf:v 'setts=pts=N/(30*TB):dts=N/(30*TB):duration=1/(30*TB)' \
  -c:a aac -b:a 224k -movflags +faststart -t 22 "$out"
ffprobe -v error -show_entries stream=codec_name,width,height,nb_frames,duration -of compact "$out"
