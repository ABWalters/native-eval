// The host owns the clipboard.
import { send } from "../renderer/stdio.ts";

export async function setStringAsync(text: string): Promise<void> {
  send({ clipboard: text });
}
