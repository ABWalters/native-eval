#!/usr/bin/env bash
# Usage: stack.sh <build|exec|run> <stack> <app|list|diff|busy>, the shape of harness/stress/stack.sh.
# `stack` is ignored. `exec` starts the release build on the current Wayland display.
set -euo pipefail
here=$(cd "$(dirname "$0")" && pwd)
cache=${NATIVE_EVAL_CACHE:-$HOME/.cache/native-eval}
verb=${1:?build, exec or run} what=${3:?app, list, diff or busy}
build=$cache/gpui/$what/apps/react-native/desktop/build
start() {
  export RN_GPUI_BUNDLE=$build/index.hbc RN_GPUI_ASSETS_DIR=$build/assets/assets
  exec "$cache/gpui/target-$what/release/react-native-gpui-pocket-review"
}
case $verb in
  build) "$here/stage.sh" "$what" ;;
  exec) start ;;
  run) "$here/stage.sh" "$what" && start ;;
  *) echo "unknown verb: $verb" >&2; exit 2 ;;
esac
