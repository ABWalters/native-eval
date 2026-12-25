#!/bin/sh
# Runs the React side and the Blood window, each reading the other's lines. Either side ends when
# the other closes its pipe.
here=$(dirname "$0")
pipes=$(mktemp -d)
trap 'rm -rf "$pipes"' EXIT
mkfifo "$pipes/events"
"$here/qjs" "$here/app.mjs" <"$pipes/events" | "$here/window" >"$pipes/events"
