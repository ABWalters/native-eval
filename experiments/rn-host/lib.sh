#!/usr/bin/env bash
# Usage: experiments/rn-host/lib.sh <host|null|rune|blood>
# Prints where build.sh put that part.
cache=${NATIVE_EVAL_CACHE:-$HOME/.cache/native-eval}/rn-host
case ${1:?host, null, rune or blood} in
  host) echo "$cache/build/rnhost" ;;
  null) echo "$cache/build/librn_null.so" ;;
  rune) echo "$cache/rune-target/release/librn_rune.so" ;;
  blood) echo "$cache/blood-out/librn_blood.so" ;;
  *) echo "unknown part: $1" >&2; exit 2 ;;
esac
