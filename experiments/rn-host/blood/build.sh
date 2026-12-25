#!/usr/bin/env bash
# Builds librn_blood.so from this package and the pinned Blood `ui`. Needs harness/setup-blood.sh
# to have run with the same NATIVE_EVAL_CACHE.
set -euo pipefail
here=$(cd "$(dirname "$0")" && pwd)
cache=${NATIVE_EVAL_CACHE:-$HOME/.cache/native-eval}
out=$cache/rn-host/blood-out
stage=$out/stage
mkdir -p "$stage/pkg/rnblood" "$cache/tmp"
export TMPDIR=$cache/tmp
for lib in verify abi ui; do rsync -a "$cache/blood-src/pkg/$lib/" "$stage/pkg/$lib/"; done
cp "$here"/*.blood "$here/shim.c" "$here/api.h" "$here/../host/backend.h" "$stage/pkg/rnblood/"
cat >"$stage/workspace.blood" <<'EOT'
Workspace { members: ["pkg/verify", "pkg/abi", "pkg/ui", "pkg/ui/tokens", "pkg/ui/authority", "pkg/ui/doc", "pkg/ui/handoff", "pkg/ui/render_plan", "pkg/ui/app", "pkg/rnblood"] }
EOT
(cd "$stage" && BLOOD_CC=$cache/bin/wgpu-cc CC=$cache/bin/wgpu-cc "$cache/blood/bin/blood" build \
  pkg/rnblood --emit cdylib -o "$out/librn_blood_core.so")
clang -O2 -Wall -Wextra -fPIC -shared -fvisibility=hidden -I"$here/../host" -I"$here" "$here/forward.c" \
  -L"$out" -lrn_blood_core -Wl,-rpath,'$ORIGIN' -o "$out/librn_blood.so"
