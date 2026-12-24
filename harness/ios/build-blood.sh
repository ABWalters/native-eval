#!/usr/bin/env bash
# Usage: harness/ios/build-blood.sh STAGE_DIR OUT_DIR [simulator]
# macOS only. Builds the app as a static library, links it with Blood's own UIKit host and
# Metal renderer, and leaves OUT_DIR/PRBlood.app. No Xcode project. Blood's toolchain and source
# come from $NATIVE_EVAL_CACHE (blood/, blood-src/).
set -euo pipefail
root=$(cd "$(dirname "$0")/../.." && pwd)
cache=${NATIVE_EVAL_CACHE:-$HOME/.cache/native-eval}
stage=$1 out=$2
case ${3:-device} in
  device) target=ios-arm64 sdk=iphoneos triple=arm64-apple-ios17.0 ;;
  simulator) target=ios-sim-arm64 sdk=iphonesimulator triple=arm64-apple-ios17.0-simulator ;;
  *) exit 2 ;;
esac
"$root/harness/stage-blood.sh" "$stage"
rm "$stage/pkg/pocket/frame.blood" "$stage/pkg/pocket/copied.blood" # the web exports
cp "$root/apps/blood/ios/exports.blood" "$stage/pkg/pocket/ios_exports.blood"
mkdir -p "$out/obj" "$out/PRBlood.app"
out=$(cd "$out" && pwd)
(cd "$stage" && blood --db db load . && blood --db db build pocket --emit staticlib \
  --target "$target" --emit-header "$out/obj/BloodApp.h" -o "$out/obj/libpocket.a")

ui=$cache/blood-src/pkg/ui
# The host is compiled from a copy, with one call added after each event for the clipboard.
mkdir -p "$out/obj/ui/ios"
cp "$ui/ios/BloodViewController.h" "$ui/ios/BloodViewController.m" "$out/obj/ui/ios/"
cp -R "$ui/mac" "$ui/ui_host_abi.h" "$ui/ui_host_abi_gen.h" "$ui/ui_clips.h" "$out/obj/ui/"
host=$out/obj/ui/ios/BloodViewController.m
sed -i.orig -e 's/^#import "BloodApp.h"$/&\
void pr_after_event(uint64_t handle);/' -e 's/^    _inFlight = NO;$/&\
    pr_after_event(handle);/' "$host"
test "$(grep -c pr_after_event "$host")" = 2 # a new Blood release may move these lines

xcrun --sdk "$sdk" clang -target "$triple" -std=c23 -fobjc-arc -O2 \
  -I "$out/obj" -I "$out/obj/ui" -I "$out/obj/ui/ios" -I "$out/obj/ui/mac" \
  "$root/apps/blood/ios/main.m" "$host" "$out/obj/ui/mac/metal_mac.m" "$out/obj/libpocket.a" \
  -framework UIKit -framework Foundation -framework Metal -framework QuartzCore \
  -framework CoreText -framework CoreGraphics -framework CoreVideo -framework ImageIO \
  -framework IOSurface -framework UniformTypeIdentifiers \
  -o "$out/PRBlood.app/PRBlood"
cp "$root/apps/blood/ios/Info.plist" "$out/PRBlood.app/Info.plist"
