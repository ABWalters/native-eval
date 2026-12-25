# A React Native desktop platform with a swappable drawing library

One C++ host runs React Native 0.89.1 (Hermes, Fabric, Yoga) and loads a drawing library through a
small C interface ([`host/backend.h`](host/backend.h)). Linux only.

| Part | What it does |
| --- | --- |
| `host/` | React Native, the event queue, the mounted view tree, scrolling, touch and text events, clipboard |
| `null/` | A drawing library that draws nothing, to test the host alone |
| `js/` | Bundling: React Native's **iOS** JavaScript, unchanged, with stand-ins for modules that need their own native code |
| `cmake/` | Builds React Native's C++ core and Hermes, from react-native-gtk |

```sh
experiments/rn-host/build.sh                # host and libraries
experiments/rn-host/bundle.sh list          # list, diff, busy or app
B=~/.cache/native-eval/rn-host
RNHOST_RELOADS=100 RNHOST_READY="#00050" $B/build/rnhost $B/build/librn_null.so $B/bundles/list.hbc
```

Needs Clang, CMake, Ninja and Node 22+.
