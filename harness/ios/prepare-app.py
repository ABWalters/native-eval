#!/usr/bin/env python3
"""Usage: harness/ios/prepare-app.py APP_DIR BUNDLE_ID   (macOS only)

Adds what App Store Connect wants from a device .app and an unsigned build may leave out: the
toolchain keys, export compliance, an icon and a privacy manifest. Changes APP_DIR in place and
keeps whatever the build already put there.
"""

import json
import plistlib
import shutil
import subprocess
import sys
import tempfile
from pathlib import Path

# Imported symbol -> the "required reason" API category it falls under, and the reason we declare.
REQUIRED_REASONS = {
    ("NSPrivacyAccessedAPICategoryFileTimestamp", "C617.1"): (
        "_stat", "_fstat", "_lstat", "_fstatat", "_getattrlist",
        "_NSFileModificationDate", "_NSURLContentModificationDateKey",
    ),
    ("NSPrivacyAccessedAPICategorySystemBootTime", "35F9.1"): ("_mach_absolute_time",),
    ("NSPrivacyAccessedAPICategoryDiskSpace", "E174.1"): ("_statfs", "_statvfs", "_fstatfs"),
    ("NSPrivacyAccessedAPICategoryUserDefaults", "CA92.1"): ("_OBJC_CLASS_$_NSUserDefaults",),
}


def output(*command):
    return subprocess.run(command, check=True, capture_output=True, text=True).stdout.strip()


def toolchain_keys():
    def sdk(what):
        return output("xcrun", "--sdk", "iphoneos", f"--show-sdk-{what}")

    xcode, build = output("xcodebuild", "-version").splitlines()
    major, minor, patch = (xcode.split()[1].split(".") + ["0", "0"])[:3]
    return {
        "BuildMachineOSBuild": output("sw_vers", "-buildVersion"),
        "DTCompiler": "com.apple.compilers.llvm.clang.1_0",
        "DTPlatformName": "iphoneos",
        "DTPlatformVersion": sdk("platform-version"),
        "DTPlatformBuild": sdk("build-version"),
        "DTSDKName": "iphoneos" + sdk("version"),
        "DTSDKBuild": sdk("build-version"),
        "DTXcode": f"{int(major):02d}{minor}{patch}",
        "DTXcodeBuild": build.split()[-1],
    }


def add_icon(app, info, png):
    with tempfile.TemporaryDirectory() as work:
        assets = Path(work, "Assets.xcassets")
        icon_set = assets / "AppIcon.appiconset"
        icon_set.mkdir(parents=True)
        shutil.copy(png, icon_set / "icon.png")
        image = {"filename": "icon.png", "idiom": "universal", "platform": "ios"}
        contents = {"images": [image | {"size": "1024x1024"}],
                    "info": {"author": "xcode", "version": 1}}
        (icon_set / "Contents.json").write_text(json.dumps(contents))
        partial = Path(work, "partial.plist")
        output("xcrun", "actool", str(assets), "--compile", str(app), "--platform", "iphoneos",
               "--minimum-deployment-target", info["MinimumOSVersion"], "--app-icon", "AppIcon",
               "--target-device", "iphone", "--output-partial-info-plist", str(partial))
        info.update(plistlib.loads(partial.read_bytes()))


def add_privacy_manifest(app, binary):
    imported = set(output("nm", "-u", "-j", str(binary)).split())
    path = app / "PrivacyInfo.xcprivacy"
    manifest = plistlib.loads(path.read_bytes()) if path.exists() else {
        "NSPrivacyTracking": False, "NSPrivacyCollectedDataTypes": []}
    declared = manifest.setdefault("NSPrivacyAccessedAPITypes", [])
    have = {entry["NSPrivacyAccessedAPIType"] for entry in declared}
    for (category, reason), symbols in REQUIRED_REASONS.items():
        if category not in have and imported.intersection(symbols):
            declared.append({"NSPrivacyAccessedAPIType": category,
                             "NSPrivacyAccessedAPITypeReasons": [reason]})
    path.write_bytes(plistlib.dumps(manifest))


def main():
    app, bundle_id = Path(sys.argv[1]), sys.argv[2]
    plist = app / "Info.plist"
    info = plistlib.loads(plist.read_bytes())
    for key, value in toolchain_keys().items():
        info.setdefault(key, value)
    info.setdefault("CFBundleSupportedPlatforms", ["iPhoneOS"])
    info.setdefault("LSRequiresIPhoneOS", True)
    info.setdefault("UISupportedInterfaceOrientations", ["UIInterfaceOrientationPortrait"])
    # The apps use no encryption beyond what iOS provides, so none needs export paperwork.
    info.setdefault("ITSAppUsesNonExemptEncryption", False)
    # iPhone only: claiming iPad would also need iPad icons and every orientation.
    info["UIDeviceFamily"] = [1]
    if "CFBundleIcons" not in info:
        icon = Path(__file__).parent / "icons" / f"{bundle_id.rsplit('.', 1)[1]}.png"
        add_icon(app, info, icon)
    plist.write_bytes(plistlib.dumps(info, fmt=plistlib.FMT_BINARY))
    add_privacy_manifest(app, app / info["CFBundleExecutable"])


if __name__ == "__main__":
    main()
