# Web wrapper baseline

[Tauri](https://tauri.app) 3 (alpha) showing the [React Native app](../react-native)'s web export in the
system's WebKitGTK. It exists so the native stacks have a web wrapper to be measured against: it
has no code of its own.

```sh
just run tauri linux
```

Needs the WebKitGTK 4.1 and GTK 3 development packages.
