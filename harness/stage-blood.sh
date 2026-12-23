#!/usr/bin/env bash
# Usage: harness/stage-blood.sh STAGE_DIR
# Lays out a Blood workspace: apps/blood beside the `ui` packages of the pinned Blood checkout.
set -euo pipefail
root=$(cd "$(dirname "$0")/.." && pwd)
cache=${NATIVE_EVAL_CACHE:-$HOME/.cache/native-eval}
stage=$1
node "$root/harness/gen-blood.mjs"
mkdir -p "$stage/pkg/pocket"
for lib in verify abi ui; do rsync -a --delete "$cache/blood-src/pkg/$lib/" "$stage/pkg/$lib/"; done
rsync -a --delete --exclude web/ --exclude linux/ --exclude ios/ "$root/apps/blood/" "$stage/pkg/pocket/"
# The Wasm exports are Blood's own `ui-preview` wrapper, bound to this app's state and messages.
sed -e 's/^namespace preview/namespace pocket/' -e 's/\bState\b/Web/g' -e 's/model: Model$/model: State/' \
  -e 's/model: Model {}/model: State.new(empty)/' -e 's/reduced: bool) -> u64/reduced: bool, empty: bool) -> u64/' \
  "$cache/blood-src/tools/ui-preview/frame.blood" >"$stage/pkg/pocket/frame.blood"
cp "$root/apps/blood/web/copied.blood" "$stage/pkg/pocket/"
cat >"$stage/workspace.blood" <<'EOT'
Workspace { members: ["pkg/verify", "pkg/abi", "pkg/ui", "pkg/ui/tokens", "pkg/ui/authority", "pkg/ui/doc", "pkg/ui/handoff", "pkg/ui/render_plan", "pkg/ui/web", "pkg/pocket"] }
EOT
