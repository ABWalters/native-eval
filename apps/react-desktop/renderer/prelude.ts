// The few globals the screens and React expect that QuickJS does not have. Import this first:
// React reads `setTimeout` while its modules load.
import * as os from "qjs:os";
import * as std from "qjs:std";
import { Platform } from "../shims/react-native.ts";

const log = (...args: unknown[]) => {
  std.err.puts(`${args.map(String).join(" ")}\n`);
  std.err.flush();
};

Object.assign(globalThis, {
  // stdout carries the protocol, so every log goes to stderr.
  console: { log, info: log, warn: log, error: log, debug: log },
  setTimeout: os.setTimeout,
  clearTimeout: os.clearTimeout,
});

// Checklist only: the app's empty-inbox switch is a web query string, so pose as the web once.
if (std.getenv("PR_EMPTY")) {
  Platform.OS = "web";
  Object.assign(globalThis, {
    window: { location: { search: "?inbox=empty" } },
    URLSearchParams: class {
      get = (name: string) => (name === "inbox" ? "empty" : null);
    },
  });
}
