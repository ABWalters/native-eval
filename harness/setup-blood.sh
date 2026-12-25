#!/usr/bin/env bash
# Installs Blood and what it needs under $NATIVE_EVAL_CACHE, with no sudo and no shell-profile
# edits: the compiler, its source at the same tag (for `ui` and the browser host), wgpu-native for
# the Linux window, and two tool wrappers. Safe to run again.
set -euo pipefail
cache=${NATIVE_EVAL_CACHE:-$HOME/.cache/native-eval}
blood=0.0.22
wgpu=v29.0.1.1
wgpu_sha=95a4d90c071005a98d03eab348beaa6b07e16eb00d1dcdb9f8348f75eb97ec5a
mkdir -p "$cache/bin" "$cache/tmp"
export TMPDIR=$cache/tmp

# `--version` of an older install names the old release: replace it, and its source.
if ! "$cache/blood/bin/blood" --version 2>/dev/null | grep -qwF "$blood"; then
  # Blood's installer checks the archive's SHA-256 before unpacking.
  dir=$(mktemp -d "$cache/tmp/blood-installer.XXXXXX")
  curl -fsSL -o "$dir/install.sh" \
    "https://raw.githubusercontent.com/anomalyco/blood/v$blood/tools/install/install.sh"
  sh "$dir/install.sh" --version $blood --root "$cache/blood"
fi

if [ "$(git -C "$cache/blood-src" describe --tags --exact-match 2>/dev/null)" != v$blood ]; then
  rm -rf "$cache/blood-src"
  git clone -q --depth 1 --branch v$blood https://github.com/anomalyco/blood "$cache/blood-src"
fi

if [ ! -f "$cache/wgpu-native/lib/libwgpu_native.so" ]; then
  dir=$(mktemp -d "$cache/tmp/wgpu.XXXXXX")
  curl -fsSL -o "$dir/wgpu.zip" \
    "https://github.com/gfx-rs/wgpu-native/releases/download/$wgpu/wgpu-linux-x86_64-release.zip"
  echo "$wgpu_sha  $dir/wgpu.zip" | sha256sum -c --quiet
  unzip -q "$dir/wgpu.zip" -d "$cache/wgpu-native"
fi

# Blood clears CPATH, so a user-level wgpu-native goes in through the C compiler (ui's README).
cat >"$cache/bin/wgpu-cc" <<EOF
#!/bin/sh
p=$cache/wgpu-native
exec clang -DUI_LINUX_HAS_WGPU=1 -I"\$p/include" -L"\$p/lib" -Wl,-rpath,"\$p/lib" "\$@"
EOF
# Wasm linking needs wasm-ld; Rust ships one as rust-lld.
lld=$(rustc --print sysroot)/lib/rustlib/x86_64-unknown-linux-gnu/bin/rust-lld
[ -x "$lld" ] || { echo "no rust-lld at $lld: install Rust with rustup" >&2; exit 1; }
printf '#!/bin/sh\nexec "%s" -flavor wasm "$@"\n' "$lld" >"$cache/bin/wasm-ld"
chmod +x "$cache/bin/wgpu-cc" "$cache/bin/wasm-ld"
# The spec's fonts, for both targets.
(cd "$(dirname "$0")" && npm install --silent)
"$cache/blood/bin/blood" --version
