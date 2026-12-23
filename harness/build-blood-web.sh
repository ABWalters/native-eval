#!/usr/bin/env bash
# Usage: harness/build-blood-web.sh STAGE_DIR OUT_DIR
# Builds the Wasm module and puts it beside Blood's own browser host from the pinned checkout.
set -euo pipefail
root=$(cd "$(dirname "$0")/.." && pwd)
cache=${NATIVE_EVAL_CACHE:-$HOME/.cache/native-eval}
stage=$1 out=$2 src=$cache/blood-src
(cd "$stage" && BLOOD_WASM_LD=$cache/bin/wasm-ld blood --db db build pocket \
  --cdylib --target wasm32-unknown-unknown -o surface.wasm)
rm -rf "$out" && mkdir -p "$out/fonts"
cp "$stage/surface.wasm" "$root/apps/blood/web/"{index.html,app.js} "$out/"
cp "$src/pkg/ui/web/js/"{abi,trap,host,window,render,editor}.js "$out/"
cp "$src/pkg/ui/linux/shaders.wgsl.inc" "$out/ui.wgsl"
fonts=$root/harness/node_modules/@expo-google-fonts
cp "$fonts"/inter/{400Regular,500Medium,600SemiBold,700Bold}/*.ttf \
  "$fonts"/jetbrains-mono/400Regular/*.ttf "$out/fonts/"

patch() { # FILE SED_EXPRESSION: fail if a new Blood release moved the line we change
  cp "$out/$1" "$out/$1.orig"
  sed -i "$2" "$out/$1"
  if cmp -s "$out/$1" "$out/$1.orig"; then echo "patch no longer applies: $1 $2" >&2; exit 1; fi
  rm "$out/$1.orig"
}
# The host passes no launch options, exposes no instance and hard-codes system fonts.
patch window.js "s/e\.open_surface(width, height, reduced ? 1 : 0)/e.open_surface(width, height, reduced ? 1 : 0, location.search.includes('inbox=empty') ? 1 : 0)/"
patch window.js "s/if (!handle) throw Error('Failed to open window')/&\n  globalThis.blood = { e, handle }/"
patch render.js "s/system-ui,sans-serif/Inter,sans-serif/g"
# It also squeezes each run to Blood's estimated width, which is too narrow for monospace. Use the
# font's own 0.6 em, which also absorbs Chromium rounding the advance up.
patch render.js "s/x + (align \& 3) \* w \/ 2, Math.round((y + h \/ 2) \* scale) \/ scale, w)/x + (align \& 3) * w \/ 2, Math.round((y + h \/ 2) * scale) \/ scale, face === FACE.mono ? text.length * size * 0.6 : w)/"
patch render.js "s/ui-monospace,SFMono-Regular,Menlo,monospace/\"JetBrains Mono\",monospace/g"
