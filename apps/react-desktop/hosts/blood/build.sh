#!/usr/bin/env bash
# Usage: build.sh <output directory>   (called by ../../stage.sh)
# `ui` is built from a workspace of its own sources, because Blood compiles a fetched package
# without the inline assembly and outside headers that `ui` needs on Linux.
set -euo pipefail
here=$(cd "$(dirname "$0")" && pwd)
app=$(cd "$here/../.." && pwd)
cache=${NATIVE_EVAL_CACHE:-$HOME/.cache/native-eval}
export PATH=$cache/blood/bin:$PATH
out=$1
stage=$out/stage
rm -rf "$stage"
mkdir -p "$stage/pkg" "$stage/app/prblood" "$out/fonts"
cp -R "$cache/blood-src/pkg/." "$stage/pkg/"
cp "$here"/*.blood "$stage/app/prblood/"
for face in inter/400Regular/Inter_400Regular inter/500Medium/Inter_500Medium \
  inter/600SemiBold/Inter_600SemiBold inter/700Bold/Inter_700Bold \
  jetbrains-mono/400Regular/JetBrainsMono_400Regular; do
  cp "$app/node_modules/@expo-google-fonts/$face.ttf" "$out/fonts/"
done
sed "s|@FONTS@|$out/fonts|" "$here/main.blood" >"$stage/app/prblood/main.blood"
printf 'Workspace { members: ["pkg/**", "app/*"] }\n' >"$stage/workspace.blood"
cd "$stage"
BLOOD_CC=$cache/bin/wgpu-cc blood build prblood.main -o "$out/window"
