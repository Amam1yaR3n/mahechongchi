#!/bin/sh
# Run from the game root. Rebuild the audition copies, leaving source files untouched.
set -eu
TMP=$(mktemp -d)
trap 'rm -f "$TMP"/*-float.wav; rmdir "$TMP"' EXIT
mkdir -p docs/audio/breakthrough/preview
ffmpeg -hide_banner -loglevel error -y -i docs/audio/breakthrough/source/mk_772_Quick-zoom-impact.wav -af atrim=start=0,asetpts=PTS-STARTPTS -ar 48000 -ac 2 -c:a pcm_f32le "$TMP"/A-quick-zoom-float.wav
ffmpeg -hide_banner -loglevel error -y -i "$TMP"/A-quick-zoom-float.wav -af loudnorm=I=-19:TP=-1.5:LRA=7:print_format=json:measured_I=-11.66:measured_LRA=0.00:measured_TP=-0.99:measured_thresh=-22.32:offset=0.01:linear=true -ar 48000 -ac 2 -c:a pcm_s24le docs/audio/breakthrough/preview/A-quick-zoom.wav
ffmpeg -hide_banner -loglevel error -y -i docs/audio/breakthrough/source/mk_3184_Sci-Fi-power.wav -af atrim=start=0:end=1.7,asetpts=PTS-STARTPTS,afade=t=out:st=1.64:d=0.06 -ar 48000 -ac 2 -c:a pcm_f32le "$TMP"/B-sci-fi-power-float.wav
ffmpeg -hide_banner -loglevel error -y -i "$TMP"/B-sci-fi-power-float.wav -af loudnorm=I=-19:TP=-1.5:LRA=7:print_format=json:measured_I=-16.31:measured_LRA=0.00:measured_TP=-3.76:measured_thresh=-26.97:offset=-0.01:linear=true -ar 48000 -ac 2 -c:a pcm_s24le docs/audio/breakthrough/preview/B-sci-fi-power.wav
ffmpeg -hide_banner -loglevel error -y -i docs/audio/breakthrough/source/mk_2599_Heavy-electric-shockwave-impact.wav -af atrim=start=2.45,asetpts=PTS-STARTPTS,afade=t=in:d=0.065 -ar 48000 -ac 2 -c:a pcm_f32le "$TMP"/C-electric-shockwave-float.wav
ffmpeg -hide_banner -loglevel error -y -i "$TMP"/C-electric-shockwave-float.wav -af loudnorm=I=-19:TP=-1.5:LRA=7:print_format=json:measured_I=-15.78:measured_LRA=0.50:measured_TP=-1.59:measured_thresh=-27.85:offset=-1.49:linear=true -ar 48000 -ac 2 -c:a pcm_s24le docs/audio/breakthrough/preview/C-electric-shockwave.wav
ffmpeg -hide_banner -loglevel error -y -i docs/audio/breakthrough/source/fs_752034_Sci-Fi-Gateway.mp3 -af atrim=start=0,asetpts=PTS-STARTPTS -ar 48000 -ac 2 -c:a pcm_f32le "$TMP"/D-sci-fi-gateway-float.wav
ffmpeg -hide_banner -loglevel error -y -i "$TMP"/D-sci-fi-gateway-float.wav -af loudnorm=I=-19:TP=-1.5:LRA=7:print_format=json:measured_I=-15.27:measured_LRA=0.00:measured_TP=-0.36:measured_thresh=-25.27:offset=-0.02:linear=true -ar 48000 -ac 2 -c:a pcm_s24le docs/audio/breakthrough/preview/D-sci-fi-gateway.wav
