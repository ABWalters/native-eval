// Downloads the pinned QuickJS-ng interpreter (a static binary) and checks it before keeping it.
//   node quickjs.mjs <target file>
import { createHash } from "node:crypto";
import { existsSync, readFileSync, writeFileSync } from "node:fs";

const VERSION = "v0.19.0";
const SHA256 = "a3ccc5e977de30b9441a9100fa07479f2e307330d9df6cd62dec0ea7e14393cb";
const URL_BASE = "https://github.com/quickjs-ng/quickjs/releases/download";
const digest = (bytes) => createHash("sha256").update(bytes).digest("hex");

const target = process.argv[2];
if (!(existsSync(target) && digest(readFileSync(target)) === SHA256)) {
  if (process.platform !== "linux" || process.arch !== "x64") {
    throw new Error("the pinned QuickJS binary is for Linux x86-64 only");
  }
  const response = await fetch(`${URL_BASE}/${VERSION}/qjs-linux-x86_64`);
  if (!response.ok) throw new Error(`QuickJS download failed: HTTP ${response.status}`);
  const binary = Buffer.from(await response.arrayBuffer());
  if (digest(binary) !== SHA256) throw new Error(`QuickJS checksum mismatch: ${digest(binary)}`);
  writeFileSync(target, binary, { mode: 0o755 });
}
