#!/usr/bin/env bash
# Installs the Exact CLI and its Linux presenters under $NATIVE_EVAL_CACHE from a clone of
# expo/exact, and assembles the `linux-sdk/` folder that an app with a grant (our clipboard)
# compiles against. Exact releases ship that folder; a source install does not.
set -euo pipefail
cache=${NATIVE_EVAL_CACHE:-$HOME/.cache/native-eval}
src=$cache/exact
bin=$cache/exact-bin/bin
# The commit the results were measured with.
[ -d "$src" ] || { git clone https://github.com/expo/exact "$src" && git -C "$src" checkout c91cb6c4; }
# Run inside the clone so rustup reads its rust-toolchain.toml (it adds the wasm32 target).
(cd "$src" && cargo install --locked --path cli --root "$cache/exact-bin")
(cd "$src" && cargo install --locked --path host/linux --features local,sends,commands,script --bins \
  --root "$cache/exact-bin")

sdk=$bin/linux-sdk
rm -rf "$sdk"
mkdir -p "$sdk" "$cache/tmp/lockseed/src"
rsync -a --no-links --exclude .git --exclude target --exclude node_modules --exclude docs \
  --exclude llp "$src/" "$sdk/"
seed=$cache/tmp/lockseed
echo 'fn main() {}' >"$seed/src/main.rs"
cat >"$seed/Cargo.toml" <<EOF
[workspace]
resolver = "2"
[package]
name = "exact-linux-provider"
version = "0.1.0"
edition = "2021"
publish = false
[dependencies]
exact-linux = { path = "$sdk/host/linux", features = ["providers", "desktop", "clipboard"] }
EOF
cp "$src/Cargo.lock" "$src/rust-toolchain.toml" "$seed/"
(cd "$seed" && cargo fetch)
cp "$seed/Cargo.lock" "$sdk/clipboard-Provider.lock"
