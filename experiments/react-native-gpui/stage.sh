#!/usr/bin/env bash
# Usage: experiments/react-native-gpui/stage.sh <app|list|diff|busy>
#   app    the unchanged PR review app, from apps/react-native
#   list, diff, busy    the screens of spec/stress.md, from the stress apps
# Mirrors the sources into the cache, installs the pinned packages and makes a release build.
set -euo pipefail
here=$(cd "$(dirname "$0")" && pwd)
root=$(cd "$here/../.." && pwd)
what=${1:?app, list, diff or busy}
cache=${NATIVE_EVAL_CACHE:-$HOME/.cache/native-eval}
stage=$cache/gpui/$what
app=$stage/apps/react-native
# The stress screens live on a branch that is not on main yet; pin the commit that was measured.
stress=${STRESS_REF:-f6dc44e}

mkdir -p "$app/desktop" "$stage/spec"
rsync -a --delete "$root/spec/" "$stage/spec/"
rsync -a --delete "$root/apps/react-native/linux-shims/" "$app/linux-shims/"
rsync -a "$here"/{package.json,package-lock.json,app.json,babel.config.js} "$app/"
rsync -a "$here/desktop/" "$app/desktop/"
cp "$root/apps/react-native/index.js" "$app/"
rm -rf "$app/src"
mkdir -p "$app/src"
case $what in
  app)
    cp "$root/apps/react-native/App.tsx" "$app/"
    rsync -a "$root/apps/react-native/src/" "$app/src/"
    ;;
  list | diff | busy)
    # The same screens and data as apps/stress/react, placed the way its stage.sh places them.
    for file in LongList List Diff Busy App; do
      git -C "$root" show "$stress:apps/stress/react/$file.tsx" >"$app/src/$file.tsx"
    done
    sed "s#'./\(Busy\|Diff\|List\|generated\)'#'./src/\1'#" "$app/src/App.tsx" >"$app/App.tsx"
    rm "$app/src/App.tsx"
    python3 -I "$root/harness/stress/gen.py" "$cache/stress-data"
    cp "$cache/stress-data/$what.json" "$app/src/data.json"
    printf "import json from './data.json';\nexport const scenario: string = '%s';\nexport const data: unknown = json;\n" \
      "$what" >"$app/src/generated.ts"
    ;;
  *) echo "unknown target: $what" >&2; exit 2 ;;
esac

cd "$app"
[ -d node_modules ] || npm ci --ignore-scripts --no-audit --no-fund
uv run --no-project --with 'fonttools==4.60.1' python "$here/fonts.py" node_modules \
  desktop/assets/fonts
export CARGO_TARGET_DIR=$cache/gpui/target-$what
# The C++ download is checked against a hash in the package. The Hermes one is not.
npx --no react-native run-desktop --release --no-packager --no-launch
