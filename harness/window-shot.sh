#!/usr/bin/env bash
# Usage: harness/window-shot.sh OUT.png COMMAND [ARG...]
# Runs COMMAND as a real Wayland window in a private headless sway at 390x844, captures it and
# stops both. It does not touch the desktop session or its buses, so it works with the screen locked.
# SETTLE (seconds, default 3) is the wait after the window appears. TAP="x y;x y" then clicks
# those points before the capture; PASTE_TO=file then saves the clipboard. The window has keyboard
# focus only if wtype is installed; some hosts write the clipboard only when focused.
set -euo pipefail
# Its own D-Bus session too, so the app cannot reach the desktop's buses (`stress/isolate.py`).
[ -n "${STRESS_ISOLATED:-}" ] || exec "$(dirname "$0")/stress/isolate.py" "$0" "$@"
out=$1; shift
mkdir -p "$(dirname "$out")"
# A private runtime dir keeps the compositor's sockets apart from the desktop session's.
run=$(mktemp -d "${XDG_RUNTIME_DIR:?}/window-shot.XXXXXX")
sway_pid= app_pid= keyboard_pid=
cleanup() {
  [ -z "$app_pid" ] || kill -- -"$app_pid" 2>/dev/null || true
  [ -z "$keyboard_pid" ] || kill "$keyboard_pid" 2>/dev/null || true
  [ -z "$sway_pid" ] || kill "$sway_pid" 2>/dev/null || true
  wait 2>/dev/null || true
  rm -rf "$run"
}
trap cleanup EXIT
cat >"$run/sway.conf" <<EOF
output HEADLESS-1 resolution 390x844 scale 1
default_border none
default_floating_border none
EOF
env -u WAYLAND_DISPLAY -u DISPLAY -u SWAYSOCK XDG_RUNTIME_DIR="$run" WLR_BACKENDS=headless \
  WLR_LIBINPUT_NO_DEVICES=1 WLR_RENDERER="${WLR_RENDERER:-pixman}" sway -c "$run/sway.conf" >"$run/sway.log" 2>&1 &
sway_pid=$!
for _ in $(seq 1 100); do
  [ -S "$run/wayland-1" ] && break
  sleep 0.1
done
[ -S "$run/wayland-1" ] || { echo "sway did not start:" >&2; tail -20 "$run/sway.log" >&2; exit 1; }
export XDG_RUNTIME_DIR="$run" WAYLAND_DISPLAY=wayland-1
unset DISPLAY HYPRLAND_INSTANCE_SIGNATURE
# A headless compositor has no keyboard, so no window takes focus. wtype holds a virtual one.
if command -v wtype >/dev/null; then
  wtype -s 600000 &
  keyboard_pid=$!
  sleep 0.5
fi
setsid "$@" >"$run/app.log" 2>&1 &
app_pid=$!
sock=("$run"/sway-ipc.*.sock)
seen=
for _ in $(seq 1 600); do
  if swaymsg -s "${sock[0]}" -t get_tree | grep -q '"pid":'; then seen=1; break; fi
  kill -0 "$app_pid" 2>/dev/null || break
  sleep 0.1
done
[ -n "$seen" ] || { echo "no window appeared:" >&2; cat "$run/app.log" >&2; exit 1; }
sleep "${SETTLE:-3}"
if [ -n "${TAP:-}" ]; then
  IFS=';' read -ra points <<<"$TAP"
  for point in "${points[@]}"; do
    # shellcheck disable=SC2086
    "$(dirname "$0")/tap.py" $point
    sleep 1.5
  done
fi
[ -z "${PASTE_TO:-}" ] || timeout 5 wl-paste -t "text/plain;charset=utf-8" >"$PASTE_TO" || echo "clipboard is empty" >&2
timeout 20 grim "$out"
echo "saved $out"
