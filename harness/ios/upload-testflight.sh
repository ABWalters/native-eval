#!/usr/bin/env bash
# Usage: harness/ios/upload-testflight.sh UNSIGNED_IPA   (macOS only)
# Puts the app in an Xcode archive, lets xcodebuild sign it with Apple's cloud-managed
# distribution certificate and upload it as "TestFlight internal testing only".
# Needs ASC_KEY_P8 (the key file's text), ASC_KEY_ID, ASC_ISSUER_ID, APPLE_TEAM_ID and
# BUILD_NUMBER. The log it prints is filtered, because this repo's logs are public.
set -euo pipefail
ipa=$1
for v in ASC_KEY_P8 ASC_KEY_ID ASC_ISSUER_ID APPLE_TEAM_ID BUILD_NUMBER; do
  [ -n "${!v:-}" ] || { echo "$v is empty: run harness/ios/testflight-setup.sh" >&2; exit 1; }
done
work=$(mktemp -d)
trap 'rm -rf "$work"' EXIT
(umask 077 && printf '%s\n' "$ASC_KEY_P8" >"$work/key.p8")

unzip -q "$ipa" -d "$work/ipa"
apps=$work/App.xcarchive/Products/Applications
mkdir -p "$apps"
mv "$work"/ipa/Payload/*.app "$apps/"
app=$(echo "$apps"/*.app)
plist() { /usr/libexec/PlistBuddy -c "$1" "$2"; }
plist "Set :CFBundleVersion $BUILD_NUMBER" "$app/Info.plist"
id=$(plist 'Print :CFBundleIdentifier' "$app/Info.plist")
version=$(plist 'Print :CFBundleShortVersionString' "$app/Info.plist")
# An ad-hoc signature, inside out, so the export has something to replace.
for code in "$app"/Frameworks/* "$app"; do
  [ ! -e "$code" ] || codesign --force --sign - "$code"
done

info=$work/App.xcarchive/Info.plist
plutil -create xml1 "$info"
plutil -insert ArchiveVersion -integer 2 "$info"
plutil -insert CreationDate -date "$(date -u +%Y-%m-%dT%H:%M:%SZ)" "$info"
plutil -insert Name -string App "$info"
plutil -insert SchemeName -string App "$info"
plutil -insert ApplicationProperties -dictionary "$info"
for pair in "ApplicationPath=Applications/$(basename "$app")" "CFBundleIdentifier=$id" \
  "CFBundleShortVersionString=$version" "CFBundleVersion=$BUILD_NUMBER" "Team=$APPLE_TEAM_ID"; do
  plutil -insert "ApplicationProperties.${pair%%=*}" -string "${pair#*=}" "$info"
done

options=$work/export.plist
plutil -create xml1 "$options"
plutil -insert method -string app-store-connect "$options"
plutil -insert destination -string upload "$options"
plutil -insert teamID -string "$APPLE_TEAM_ID" "$options"
plutil -insert signingStyle -string automatic "$options"
plutil -insert testFlightInternalTestingOnly -bool true "$options"
plutil -insert manageAppVersionAndBuildNumber -bool false "$options"

echo "Uploading $id $version ($BUILD_NUMBER)"
status=0
xcodebuild -exportArchive -archivePath "$work/App.xcarchive" -exportPath "$work/export" \
  -exportOptionsPlist "$options" -allowProvisioningUpdates \
  -authenticationKeyPath "$work/key.p8" -authenticationKeyID "$ASC_KEY_ID" \
  -authenticationKeyIssuerID "$ASC_ISSUER_ID" >"$work/log" 2>&1 || status=$?
# Errors, warnings and the verdict only, with certificate names and addresses cut out.
grep -E 'error|warning:|ITMS-|EXPORT|Upload' "$work/log" |
  sed -E -e 's/(Apple|iPhone) (Distribution|Development): [^"]*/\1 \2: [hidden]/g' \
    -e 's/[[:alnum:]._%+-]+@[[:alnum:].-]+/[hidden]/g' || true
exit "$status"
