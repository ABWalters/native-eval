#!/usr/bin/env bash
# Usage: experiments/rn-host/shot.sh <null|rune|blood> <bundle> <out.png> [command...]
# Starts the app in a private headless sway at SIZE (390x844), runs `command` (with the sway's
# environment, so wtype and friends reach it), saves a screenshot and stops.
set -euo pipefail
here=$(cd "$(dirname "$0")" && pwd)
cache=${NATIVE_EVAL_CACHE:-$HOME/.cache/native-eval}
lib=${1:?null, rune or blood} bundle=${2:?bundle} png=$(realpath -m "${3:?out.png}")
shift 3
run=$(mktemp -d "${XDG_RUNTIME_DIR:?}/rn-host.XXXXXX")
sway_pid= app_pid=
cleanup() {
  [ -z "$app_pid" ] || kill "$app_pid" 2>/dev/null || true
  [ -z "$sway_pid" ] || kill "$sway_pid" 2>/dev/null || true
  wait 2>/dev/null || true
  rm -rf "$run"
}
trap cleanup EXIT
size=${SIZE:-390x844}
printf 'output HEADLESS-1 resolution %s scale 1\ndefault_border none\n' "$size" >"$run/sway.conf"
env -u WAYLAND_DISPLAY -u DISPLAY -u SWAYSOCK XDG_RUNTIME_DIR="$run" WLR_BACKENDS=headless \
  WLR_LIBINPUT_NO_DEVICES=1 WLR_RENDERER="${WLR_RENDERER:-vulkan}" sway -c "$run/sway.conf" >"$run/sway.log" 2>&1 &
sway_pid=$!
for _ in $(seq 1 100); do
  [ -S "$run/wayland-1" ] && break
  sleep 0.1
done
[ -S "$run/wayland-1" ] || { tail -20 "$run/sway.log" >&2; exit 2; }
in_sway=(env -u DISPLAY -u HYPRLAND_INSTANCE_SIGNATURE XDG_RUNTIME_DIR="$run" WAYLAND_DISPLAY=wayland-1)
"${in_sway[@]}" RNHOST_FONTS="$cache/rn-host/fonts" \
  "$("$here/lib.sh" host)" "$("$here/lib.sh" "$lib")" "$bundle" --size "$size" &
app_pid=$!
sleep "${SETTLE:-2}"
[ $# -eq 0 ] || "${in_sway[@]}" "$@"
"${in_sway[@]}" grim "$png"
if ! kill -0 "$app_pid" 2>/dev/null; then
  status=0
  wait "$app_pid" || status=$?
  app_pid=
  echo "the app exited with status $status" >&2
  exit "$status"
fi
