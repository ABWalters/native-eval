#!/usr/bin/env bash
# Usage: stage.sh <blood|rune> <output directory>
# Builds one whole app into a directory: the JavaScript bundle, QuickJS, the host window as
# `window` and the `pocket-review` launcher. For blood, run harness/setup-blood.sh first.
set -euo pipefail
here=$(cd "$(dirname "$0")" && pwd)
cache=${NATIVE_EVAL_CACHE:-$HOME/.cache/native-eval}
host=${1:?blood or rune}
mkdir -p "${2:?output directory}"
out=$(cd "$2" && pwd)
[ -d "$here/node_modules" ] || (cd "$here" && npm install --silent)
node "$here/build.mjs" "$out"
node "$here/renderer/quickjs.mjs" "$out/qjs"
case $host in
  blood) "$here/hosts/blood/build.sh" "$out" ;;
  rune)
    CARGO_TARGET_DIR=$cache/react-rune-target cargo build --release \
      --manifest-path "$here/hosts/rune/Cargo.toml"
    cp "$cache/react-rune-target/release/react-rune-host" "$out/window"
    ;;
  *) echo "unknown host: $host" >&2; exit 2 ;;
esac
cp "$here/launch.sh" "$out/pocket-review"
chmod +x "$out/pocket-review"
