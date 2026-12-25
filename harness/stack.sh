#!/usr/bin/env bash
# Usage: harness/stack.sh <run|test|shot|build|exec|bin> <react-native|exact|rune|blood|react-blood|react-rune>
#          <web|linux>     (react-blood, react-rune and tauri: linux only)
# The justfile calls this. Tools and build output live under $NATIVE_EVAL_CACHE.
set -euo pipefail
root=$(cd "$(dirname "$0")/.." && pwd)
cache=${NATIVE_EVAL_CACHE:-$HOME/.cache/native-eval}
export PATH=$cache/exact-bin/bin:$cache/wbg/bin:$cache/blood/bin:$PATH
[ ! -d "$cache/rn-gtk/venv/bin" ] || export PATH=$PATH:$cache/rn-gtk/venv/bin
export CARGO_TARGET_DIR=$cache/rune-target
export EXPO_NO_TELEMETRY=1
verb=${1:?run, test or shot} stack=${2:?react-native, exact, rune, blood, react-blood or react-rune} target=${3:?web or linux}
app=$root/apps/$stack
case $stack in react-blood | react-rune) app=$root/apps/react-desktop ;; esac
react_out=$cache/$stack
shots=$root/harness/shots/$stack-$target
rune_src=${RUNE_SRC:-$cache/rune}
rune_web=$cache/rune-web
blood_stage=$cache/blood-app
blood_bin=$cache/blood-out/pocket-review
blood_web=$cache/blood-web
case $stack in react-native) port=8091 ;; exact) port=8766 ;; rune) port=8092 ;; blood) port=8093 ;; react-blood | react-rune | tauri) port=0 ;; *) exit 2 ;; esac
url=http://127.0.0.1:$port/
case $target in
  web | linux)
    case $stack-$target in
      react-blood-web | react-rune-web | tauri-web)
        echo "$stack is Linux only; for the web use react-native" >&2; exit 2 ;;
    esac
    ;;
  ios) echo "iOS builds run on GitHub Actions (see README.md)" >&2; exit 2 ;;
  *) echo "unknown target: $target" >&2; exit 2 ;;
esac

prepare() { # install dependencies and generate inputs
  [ -d "$root/harness/node_modules" ] || (cd "$root/harness" && npm install)
  case $stack in
    react-native) [ -d "$app/node_modules" ] || (cd "$app" && npm install) ;;
    exact) node "$root/harness/gen-exact.mjs" ;;
    blood)
      "$root/harness/stage-blood.sh" "$blood_stage"
      (cd "$blood_stage" && blood --db db load .)
      ;;
    react-blood | react-rune) [ -d "$app/node_modules" ] || (cd "$app" && npm install) ;;
    tauri)
      rn=$root/apps/react-native
      [ -d "$rn/node_modules" ] || (cd "$rn" && npm install)
      (cd "$rn" && npx expo export --platform web --output-dir "$app/dist" >/dev/null)
      ;;
  esac
}

build() {
  case $stack-$target in
    react-native-linux) (cd "$app" && npx react-native run-linux --release --build-only) ;;
    exact-linux) (cd "$app" && rm -rf target/exact-linux/build && exact build linux) ;;
    rune-linux) cargo build --release --manifest-path "$app/Cargo.toml" ;;
    rune-web) (cd "$app" && "$rune_src/scripts/web-build.sh" pocket-review --out "$rune_web") ;;
    blood-linux)
      mkdir -p "$(dirname "$blood_bin")"
      (cd "$blood_stage" && BLOOD_CC=$cache/bin/wgpu-cc blood --db db build pocket.main -o "$blood_bin")
      ;;
    blood-web) "$root/harness/build-blood-web.sh" "$blood_stage" "$blood_web" ;;
    react-*-linux) "$app/stage.sh" "${stack#react-}" "$react_out" ;;
    tauri-linux) CARGO_TARGET_DIR=$cache/tauri-target cargo build --release --manifest-path "$app/Cargo.toml" ;;
  esac
}

binary() { # the native executable that build() made
  case $stack in
    react-native) echo "$app/linux/build/Release/pocket-review" ;;
    exact) echo "$app"/target/exact-linux/build/app-*/app ;;
    rune) echo "$CARGO_TARGET_DIR/release/pocket-review" ;;
    blood) echo "$blood_bin" ;;
    react-blood | react-rune) echo "$react_out/pocket-review" ;;
    tauri) echo "$cache/tauri-target/release/pocket-review-tauri" ;;
  esac
}

serve() { # the web server, in the foreground
  case $stack in
    react-native) cd "$app" && exec npx expo start --web --port $port ;;
    exact) cd "$app" && exec exact dev web --port $port ;;
    rune) exec python3 -m http.server $port --bind 127.0.0.1 -d "$rune_web" ;;
    blood) exec python3 -m http.server $port --bind 127.0.0.1 -d "$blood_web" ;;
  esac
}

start_server() { # in the background, stopped on exit
  # Another project's server on the port would be tested in place of ours.
  if ss -ltn "sport = :$port" | grep -q LISTEN; then
    echo "port $port is busy: stop whatever holds it first" >&2
    exit 1
  fi
  log=$cache/$stack-web.log
  setsid "$0" run "$stack" web >"$log" 2>&1 &
  server=$!
  trap 'kill -- -"$server" 2>/dev/null || true' EXIT
  for _ in $(seq 1 1200); do
    curl -sf -o /dev/null "$url" && return
    kill -0 "$server" 2>/dev/null || break
    sleep 0.5
  done
  echo "the web server did not start:" >&2
  tail -20 "$log" >&2
  exit 1
}

mkdir -p "$cache" "$root/harness/shots"
# `exec` starts what is already built, so that nothing else is timed by harness/bench.py.
[ "$verb" = exec ] || prepare
# GTK finds the app's fonts through this file.
[ "$stack-$target" != react-native-linux ] || export FONTCONFIG_FILE=$app/linux/fonts.conf
[ "$stack-$target" != blood-linux ] || export FONTCONFIG_FILE=$app/linux/fonts.conf
# These renderers need Vulkan, which a software-rendered headless compositor cannot present.
case $stack-$verb in
  blood-shot | react-blood-shot | react-rune-shot) export WLR_RENDERER=${WLR_RENDERER:-vulkan} ;;
esac

if [ "$stack-$verb" = tauri-test ]; then
  build # no code of its own: react-native's checks cover what it shows
  exit
fi

case $verb in
  build) build ;;
  exec) exec "$(binary)" ;;
  bin) binary ;;
  run)
    build
    if [ "$target" = web ]; then serve; else exec "$(binary)"; fi
    ;;
  shot)
    if [ "$target" = web ]; then
      start_server
      node "$root/harness/shot-web.mjs" "$url" "$shots"
    else
      build
      tap="190 180"
      [ "$stack" != exact ] || tap="190 200" # below the GTK title bar
      SETTLE=5 "$root/harness/window-shot.sh" "$shots-inbox.png" "$(binary)"
      SETTLE=5 TAP="$tap" "$root/harness/window-shot.sh" "$shots-diff.png" "$(binary)"
    fi
    ;;
  test)
    case $stack in
      react-native) (cd "$app" && npx tsc --noEmit && npx vitest run) ;;
      exact)
        (cd "$app" && exact check "$target" app.contract && exact test \
          && exact test copy.test.contract)
        ;;
      rune)
        cargo test --manifest-path "$app/Cargo.toml"
        cargo build --manifest-path "$app/Cargo.toml"
        node "$root/harness/checklist.mjs" rune
        ;;
      blood)
        (cd "$blood_stage" && blood --db db test pocket)
        # The checklist drives a headless mode of the native binary, for both targets.
        (target=linux; cd "$blood_stage" && mkdir -p "$(dirname "$blood_bin")" \
          && BLOOD_CC=$cache/bin/wgpu-cc blood --db db build pocket.main -o "$blood_bin")
        BLOOD_BIN=$blood_bin node "$root/harness/checklist.mjs" blood
        ;;
      react-blood | react-rune)
        (cd "$app" && npx tsc --noEmit)
        build
        [ "$stack" != react-blood ] \
          || (cd "$react_out/stage" && BLOOD_CC=$cache/bin/wgpu-cc blood test prblood.draw_tests)
        REACT_DESKTOP_DIR=$react_out node "$root/harness/checklist.mjs" "$stack"
        ;;
    esac
    if [[ $stack == react-blood || $stack == react-rune ]]; then
      : # built above
    elif [ "$target" = linux ] || [ "$stack" = rune ]; then
      build
    elif [ "$stack" = blood ]; then
      build
      start_server
      node "$root/harness/blood-web-check.mjs" "$url"
    else
      start_server
      (cd "$app" && BASE_URL=http://127.0.0.1:$port npx --prefix "$root/harness" \
        playwright test -c "$root/harness/playwright.config.mjs" e2e)
      node "$root/harness/checklist.mjs" "$stack"
    fi
    ;;
  *) echo "unknown verb: $verb" >&2; exit 2 ;;
esac
