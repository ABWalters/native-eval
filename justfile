# stack: react-native | exact | rune | blood
#        Linux only: react-blood | react-rune | tauri
# target: web | linux    (iOS: .github/workflows/ios.yml)

default:
    @just --list

# Build the app and open it: a dev server on web, a window on Linux.
run stack target:
    harness/stack.sh run {{stack}} {{target}}

# The targeted checks for one cell.
test stack target:
    harness/stack.sh test {{stack}} {{target}}

# Screenshot the inbox and PR #12's diff into harness/shots/.
shot stack target:
    harness/stack.sh shot {{stack}} {{target}}

# Open a stress screen (list | diff | busy) on your own display (spec/stress.md).
stress stack scenario:
    harness/stress/stack.sh run {{stack}} {{scenario}}
