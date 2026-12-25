#!/usr/bin/env bash
# Usage: experiments/rn-host/build.sh
# Builds the host and the drawing libraries into $NATIVE_EVAL_CACHE/rn-host/build.
set -euo pipefail
here=$(cd "$(dirname "$0")" && pwd)
cache=${NATIVE_EVAL_CACHE:-$HOME/.cache/native-eval}
build=$cache/rn-host/build
[ ! -d "$cache/rn-gtk/venv/bin" ] || export PATH=$PATH:$cache/rn-gtk/venv/bin
export TMPDIR=$cache/tmp
mkdir -p "$TMPDIR"
[ -d "$here/node_modules" ] || (cd "$here" && npm ci --no-audit --no-fund)
cmake -S "$here" -B "$build" -G Ninja -DCMAKE_BUILD_TYPE=Release \
  -DCMAKE_C_COMPILER=clang -DCMAKE_CXX_COMPILER=clang++
cmake --build "$build" -j "${JOBS:-10}"

# The fonts the app names, the same files for both libraries.
mkdir -p "$cache/rn-host/fonts"
cp "$here"/node_modules/@expo-google-fonts/inter/{400Regular,500Medium,600SemiBold,700Bold}/*.ttf \
  "$here"/node_modules/@expo-google-fonts/jetbrains-mono/{400Regular,500Medium}/*.ttf \
  "$cache/rn-host/fonts/"

CARGO_TARGET_DIR=$cache/rn-host/rune-target cargo build --release \
  --manifest-path "$here/rune/Cargo.toml"

"$here/blood/build.sh"
