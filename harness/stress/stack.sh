#!/usr/bin/env bash
# Usage: harness/stress/stack.sh <run|build|exec> <stack> <list|diff|busy>
#   run     build, then open the scenario in a window on your desktop
#   build   make the data and the program
#   exec    start what `build` made (used by run.py)
set -euo pipefail
root=$(cd "$(dirname "$0")/../.." && pwd)
cache=${NATIVE_EVAL_CACHE:-$HOME/.cache/native-eval}
verb=${1:?run, build or exec} stack=${2:?stack} scenario=${3:?list, diff or busy}
case $scenario in list | diff | busy) ;; *) echo "unknown scenario: $scenario" >&2; exit 2 ;; esac
export STRESS_SCENARIO=$scenario STRESS_DATA=$cache/stress-data
out=$cache/stress-target/$stack
bin=$out/$scenario/app
stage=$cache/stress-stage/$stack
export EXPO_NO_TELEMETRY=1
args=()
[ ! -d "$cache/rn-gtk/venv/bin" ] || export PATH=$PATH:$cache/rn-gtk/venv/bin
export PATH=$cache/blood/bin:$PATH

staged() { # mirror the React Native app with the stress screens in it, dependencies installed
  "$root/apps/stress/react/stage.sh" "$stage" "$scenario" "$STRESS_DATA" "$@"
  [ -d "$stage/apps/react-native/node_modules" ] || (cd "$stage/apps/react-native" && npm install)
  mkdir -p "$out/$scenario"
}

case $stack in
  rune)
    bin=$out/release/stress-rune
    build() {
      CARGO_TARGET_DIR=$out cargo build --release --manifest-path "$root/apps/stress/rune/Cargo.toml"
    }
    ;;
  blood)
    bin=$out/$scenario/stress
    args=("$scenario" "$STRESS_DATA")
    build() {
      stage=$cache/stress-stage/blood
      mkdir -p "$stage/pkg" "$stage/app/stress" "$out/$scenario"
      cp -R "$cache/blood-src/pkg/." "$stage/pkg/"
      rsync -a --delete "$root/apps/stress/blood/" "$stage/app/stress/"
      printf 'Workspace { members: ["pkg/**", "app/*"] }\n' >"$stage/workspace.blood"
      (cd "$stage" && BLOOD_CC=$cache/bin/wgpu-cc blood build stress.main -o "$bin")
    }
    ;;
  exact)
    stage=$cache/stress-stage/exact-$scenario
    bin=$out/$scenario/app
    export PATH=$cache/exact-bin/bin:$PATH
    build() {
      "$root/apps/stress/exact/stage.py" "$stage" "$scenario" "$STRESS_DATA"
      (cd "$stage" && rm -rf target/exact-linux/build && exact build linux)
      rm -rf "$out/$scenario"
      mkdir -p "$out"
      cp -a "$stage"/target/exact-linux/build/app-* "$out/$scenario"
    }
    ;;
  react-native)
    build() {
      staged
      (cd "$stage/apps/react-native" && npx react-native run-linux --release --build-only)
      rm -rf "$out/$scenario"
      cp -a "$stage/apps/react-native/linux/build/Release" "$out/$scenario"
      cp "$out/$scenario/pocket-review" "$bin"
    }
    export FONTCONFIG_FILE=$stage/apps/react-native/linux/fonts.conf
    ;;
  react-blood | react-rune)
    bin=$out/$scenario/pocket-review
    build() {
      staged "${stack#react-}"
      "$stage/apps/react-desktop/stage.sh" "${stack#react-}" "$out/$scenario"
    }
    ;;
  tauri)
    build() {
      staged
      (cd "$stage/apps/react-native" &&
        npx expo export --platform web --output-dir "$stage/apps/tauri/dist" >/dev/null)
      CARGO_TARGET_DIR=$out/cargo cargo build --release \
        --manifest-path "$stage/apps/tauri/Cargo.toml"
      cp "$out/cargo/release/pocket-review-tauri" "$bin"
    }
    ;;
  *) echo "no stress app for stack: $stack" >&2; exit 2 ;;
esac

data() { python3 -I "$root/harness/stress/gen.py" "$STRESS_DATA"; }

case $verb in
  build) data && build ;;
  exec) exec "$bin" "${args[@]}" ;;
  run) data && build && exec "$bin" "${args[@]}" ;;
  *) echo "unknown verb: $verb" >&2; exit 2 ;;
esac
