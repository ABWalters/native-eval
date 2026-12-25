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
