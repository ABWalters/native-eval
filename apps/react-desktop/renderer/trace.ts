// `PR_TRACE=1` logs when each step of the bridge happens, to stderr, on the clock the hosts use
// (`CLOCK_MONOTONIC`, microseconds): `harness/stress/trace.py` reads it.
import * as os from "qjs:os";
import * as std from "qjs:std";

export const tracing = Boolean(std.getenv("PR_TRACE"));

export function trace(event: string, bytes = 0): void {
  if (tracing) std.err.puts(`TRACE ${Math.round(os.now())} js ${event} ${bytes}\n`);
}
