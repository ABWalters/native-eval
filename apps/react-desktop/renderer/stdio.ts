// JSON lines on stdin and stdout.
import * as os from "qjs:os";
import * as std from "qjs:std";
import { trace } from "./trace.ts";
import { decodeUtf8 } from "./utf8.ts";

export function send(message: object): void {
  const line = `${JSON.stringify(message)}\n`;
  trace("serialised", line.length);
  std.out.puts(line);
  std.out.flush();
  trace("written", line.length);
}

export function receive(onLine: (line: string) => void): void {
  const chunk = new Uint8Array(4096);
  let pending: number[] = [];
  os.setReadHandler(0, () => {
    const size = os.read(0, chunk.buffer, 0, chunk.length);
    // The host has gone. Exit even if timers are still waiting.
    if (size <= 0) std.exit(0);
    for (const byte of chunk.subarray(0, size)) {
      // Decode whole lines only, so a character split across reads stays intact.
      if (byte !== 10) pending.push(byte);
      else {
        trace("event", pending.length);
        onLine(decodeUtf8(new Uint8Array(pending)));
        pending = [];
      }
    }
  });
}
