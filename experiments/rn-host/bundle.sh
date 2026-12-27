#!/usr/bin/env bash
# Usage: experiments/rn-host/bundle.sh <list|diff|busy|app|input|grid-ITEMS-box|grid-ITEMS-text>
# Writes $cache/rn-host/bundles/<name>.hbc: the app as React Native's iOS JavaScript, compiled to
# Hermes bytecode. `app` is apps/react-native; the others are the screens in apps/stress/react.
set -euo pipefail
here=$(cd "$(dirname "$0")" && pwd)
root=$(cd "$here/../.." && pwd)
cache=${NATIVE_EVAL_CACHE:-$HOME/.cache/native-eval}
name=${1:?list, diff, busy, app, input or grid-ITEMS-box|text}
stage=$cache/rn-host/stage/$name
out=$cache/rn-host/bundles
export TMPDIR=$cache/tmp
mkdir -p "$stage/app" "$stage/spec" "$out" "$TMPDIR"
rsync -a --delete "$root/spec/" "$stage/spec/"
rsync -a --delete "$here/js/" "$stage/js/"
rm -rf "$stage/apps"
mkdir -p "$stage/apps/react-native"
if [ "$name" = app ]; then
  cp -R "$root/apps/react-native/App.tsx" "$root/apps/react-native/src" "$stage/apps/react-native/"
elif [[ $name =~ ^grid-([0-9]+)-(box|text)$ ]]; then
  mkdir -p "$stage/apps/react-native/src"
  cp "$here/bench/Grid.tsx" "$stage/apps/react-native/src/"
  echo "export { Grid as default } from './src/Grid';" >"$stage/apps/react-native/App.tsx"
  printf "export const count: number = %s;\nexport const part: string = '%s';\n" \
    "${BASH_REMATCH[1]}" "${BASH_REMATCH[2]}" >"$stage/apps/react-native/src/generated.ts"
elif [ "$name" = input ]; then
  mkdir -p "$stage/apps/react-native/src"
  cp "$here/bench/Input.tsx" "$stage/apps/react-native/src/"
  echo "export { Input as default } from './src/Input';" >"$stage/apps/react-native/App.tsx"
else
  data=$cache/stress-data
  python3 -I "$root/harness/stress/gen.py" "$data"
  src=$stage/apps/react-native/src
  mkdir -p "$src"
  cp "$root/apps/stress/react/"{LongList,List,Diff,Busy}.tsx "$src/"
  sed "s#'./\(Busy\|Diff\|List\|generated\)'#'./src/\1'#" "$root/apps/stress/react/App.tsx" \
    >"$stage/apps/react-native/App.tsx"
  {
    echo "import json from './data.json';"
    echo "export const scenario: string = '$name';"
    echo "export const data: unknown = json;"
  } >"$src/generated.ts"
  cp "$data/$name.json" "$src/data.json"
fi
cat >"$stage/index.js" <<'EOT'
import { AppRegistry } from 'react-native';
import App from './apps/react-native/App';

AppRegistry.registerComponent('main', () => App);
EOT
cp "$stage/js/metro.config.js" "$stage/metro.config.js"
mv "$stage/js/shims" "$stage/shims.new" && rm -rf "$stage/shims" && mv "$stage/shims.new" "$stage/shims"
echo "module.exports = { presets: ['module:@react-native/babel-preset'] };" >"$stage/babel.config.js"
printf '{ "name": "stage", "version": "0.0.0", "dependencies": { "react-native": "0.89.1" },\n  "devDependencies": { "@react-native/community-cli-plugin": "0.89.1" } }\n' \
  >"$stage/package.json"
ln -sfn "$here/node_modules" "$stage/node_modules"
(cd "$stage" && RNHOST_DIR=$here node node_modules/react-native/cli.js bundle --platform ios \
  --dev false --minify true --entry-file index.js --bundle-output "$out/$name.js" --reset-cache)
"$cache/rn-host/build/hermes/bin/hermesc" -emit-binary -O -w -out "$out/$name.hbc" "$out/$name.js"
echo "wrote $out/$name.hbc"
