#!/usr/bin/env bash
# Usage: harness/ios/package-ipa.sh APP_DIR IPA BUNDLE_ID DISPLAY_NAME   (macOS only)
# Zips a device .app into an unsigned IPA, then checks what is inside the IPA itself.
set -euo pipefail
app=$1 ipa=$2 id=$3 name=$4
mkdir -p "$(dirname "$ipa")"
ipa=$(cd "$(dirname "$ipa")" && pwd)/$(basename "$ipa")
stage=$(mktemp -d)
mkdir "$stage/Payload"
cp -R "$app" "$stage/Payload/"
python3 -I "$(dirname "$0")/prepare-app.py" "$stage/Payload/$(basename "$app")" "$id"
(cd "$stage" && zip -qry "$ipa" Payload)

check=$(mktemp -d)
unzip -q "$ipa" -d "$check"
app=$check/Payload/$(basename "$app")
value() { /usr/libexec/PlistBuddy -c "Print :$1" "$app/Info.plist"; }
binary=$app/$(value CFBundleExecutable)
test "$(lipo -archs "$binary")" = arm64
xcrun vtool -show-build "$binary" | tee "$check/platform.txt"
grep -Eq 'platform[[:space:]]+IOS$' "$check/platform.txt" # IOSSIMULATOR would not match
test "$(value CFBundleIdentifier)" = "$id"
# iOS shows CFBundleName when there is no display name (Exact leaves out an identical one).
# PlistBuddy prints its "Does Not Exist" on stdout, so go by its exit status.
shown=$(value CFBundleDisplayName) || shown=$(value CFBundleName)
echo "shown on the phone as: $shown"
test "$shown" = "$name"
test ! -e "$app/embedded.mobileprovision"
test "$(value ITSAppUsesNonExemptEncryption)" = false
test "$(value CFBundleIcons:CFBundlePrimaryIcon:CFBundleIconName)" = AppIcon
echo "$name ($id), minimum iOS $(value MinimumOSVersion)"
ls -l "$ipa"
shasum -a 256 "$ipa"
