#!/usr/bin/env bash
# Usage: experiments/rn-blood-spike/build.sh [tsan]
# Builds libbridge.so from bridge/ and the pinned Blood `ui`, then the C++ test that loads it.
# Needs harness/setup-blood.sh to have run with the same NATIVE_EVAL_CACHE.
set -euo pipefail
here=$(cd "$(dirname "$0")" && pwd)
cache=${NATIVE_EVAL_CACHE:-$HOME/.cache/native-eval}
variant=${1:-plain}
out=$cache/rn-blood-spike-out/$variant
stage=$out/stage
mkdir -p "$stage/pkg/bridge" "$cache/tmp"
export TMPDIR=$cache/tmp
for lib in verify abi ui; do rsync -a --delete "$cache/blood-src/pkg/$lib/" "$stage/pkg/$lib/"; done
rsync -a --delete "$here/bridge/" "$stage/pkg/bridge/"
cat >"$stage/workspace.blood" <<'EOT'
Workspace { members: ["pkg/verify", "pkg/abi", "pkg/ui", "pkg/ui/tokens", "pkg/ui/authority", "pkg/ui/doc", "pkg/ui/handoff", "pkg/ui/render_plan", "pkg/bridge"] }
EOT
flags=()
cc=$cache/bin/wgpu-cc
if [ "$variant" = tsan ]; then
  # Only Blood's C host and the test are instrumented. The shared runtime lets the library link.
  lib=$(dirname "$(clang -print-file-name=libclang_rt.tsan.so)")
  flags=(-fsanitize=thread -shared-libsan -g -Wl,-rpath,"$lib")
  cc=$out/tsan-cc
  printf '#!/bin/sh\nexec "%s" -fsanitize=thread -shared-libsan -g -Wl,-rpath,"%s" "$@"\n' \
    "$cache/bin/wgpu-cc" "$lib" >"$cc"
  chmod +x "$cc"
fi
(cd "$stage" && BLOOD_CC=$cc CC=$cc "$cache/blood/bin/blood" build pkg/bridge \
  --emit cdylib --emit-header "$out/bridge.h" -o "$out/libbridge.so")
clang++ -std=c++20 -O2 -Wall -Wextra "${flags[@]}" -I"$out" "$here/spike.cpp" -ldl -pthread -o "$out/spike"
echo "built $out"
