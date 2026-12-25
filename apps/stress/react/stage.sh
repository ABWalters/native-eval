#!/usr/bin/env bash
# Usage: stage.sh <stage directory> <list|diff|busy> <data directory> [blood|rune]
# Mirrors the React Native app and its two wrappers into the stage directory, with the stress
# screens in place of the app, so their own build scripts make the stress builds.
set -euo pipefail
here=$(cd "$(dirname "$0")" && pwd)
root=$(cd "$here/../../.." && pwd)
stage=${1:?stage directory} scenario=${2:?scenario} data=${3:?data directory} host=${4:-}
mkdir -p "$stage/apps"
for part in apps/react-native apps/react-desktop apps/tauri spec harness/stack.sh; do
  mkdir -p "$stage/$(dirname "$part")"
  rsync -a --exclude node_modules --exclude target --exclude dist --exclude /linux/build \
    --exclude .expo "$root/$part" "$stage/$(dirname "$part")/"
done
app=$stage/apps/react-native
rm -rf "$app/src"
mkdir -p "$app/src"
cp "$here"/{LongList,List,Diff,Busy}.tsx "$app/src/"
# The custom hosts have no FlatList: a list of their own.
[ -z "$host" ] || cp "$here/desktop/LongList.$host.tsx" "$app/src/LongList.tsx"
[ "$host" != blood ] || python3 -I "$here/desktop/blood-wheel.py" "$stage/apps"
sed "s#'./\(Busy\|Diff\|List\|generated\)'#'./src/\1'#" "$here/App.tsx" >"$app/App.tsx"
{
  echo "import json from './data.json';"
  echo "export const scenario: string = '$scenario';"
  echo "export const data: unknown = json;"
} >"$app/src/generated.ts"
cp "$data/$scenario.json" "$app/src/data.json"
