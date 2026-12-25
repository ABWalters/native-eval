#!/usr/bin/env bash
# Usage: experiments/rn-blood-spike/run.sh [tsan]
# Runs the built test in a private headless sway, away from the desktop session.
# SCALE (default 2) is the output scale, SECONDS_LOAD (10) how long measure and draw overlap,
# SHOT=file.png saves one page, CJK_FONT overrides the font registered for wide characters.
set -euo pipefail
cache=${NATIVE_EVAL_CACHE:-$HOME/.cache/native-eval}
variant=${1:-plain}
out=$cache/rn-blood-spike-out/$variant
scale=${SCALE:-2}
cjk=${CJK_FONT:-$(fc-match -f '%{file}' 'Noto Sans CJK JP')}
run=$(mktemp -d "${XDG_RUNTIME_DIR:?}/blood-spike.XXXXXX")
sway_pid=
cleanup() {
  [ -z "$sway_pid" ] || kill "$sway_pid" 2>/dev/null || true
  wait 2>/dev/null || true
  rm -rf "$run"
}
trap cleanup EXIT
# 1800 px is a whole number of points at scales 1, 1.25, 1.5 and 2.
cat >"$run/sway.conf" <<EOF
output HEADLESS-1 resolution 1800x1800 scale $scale
default_border none
EOF
env -u WAYLAND_DISPLAY -u DISPLAY -u SWAYSOCK XDG_RUNTIME_DIR="$run" WLR_BACKENDS=headless \
  WLR_LIBINPUT_NO_DEVICES=1 WLR_RENDERER="${WLR_RENDERER:-vulkan}" sway -c "$run/sway.conf" >"$run/sway.log" 2>&1 &
sway_pid=$!
for _ in $(seq 1 100); do
  [ -S "$run/wayland-1" ] && break
  sleep 0.1
done
[ -S "$run/wayland-1" ] || { echo "sway did not start:" >&2; tail -20 "$run/sway.log" >&2; exit 2; }
status=0
env -u DISPLAY -u HYPRLAND_INSTANCE_SIGNATURE XDG_RUNTIME_DIR="$run" WAYLAND_DISPLAY=wayland-1 \
  timeout 900 "$out/spike" "$out/libbridge.so" "$scale" "$cjk" "${SECONDS_LOAD:-10}" ${SHOT:+"$SHOT"} ||
  status=$?
exit $status
