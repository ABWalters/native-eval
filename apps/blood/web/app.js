// Loads the fonts before Blood's host paints its first frame, then puts Copy on the clipboard.
await Promise.all(['400 13px Inter', '500 13px Inter', '600 13px Inter', '700 13px Inter',
  "400 13px 'JetBrains Mono'"].map((font) => document.fonts.load(font)));
await import('./host.js');

const shown = document.getElementById('copied');
let copies = 0;
function copyOnPress() {
  const { e, handle } = globalThis.blood ?? {};
  if (!e) return;
  // One press raises several of these events, and the text may repeat: count presses, not text.
  const count = e.copy_count(handle);
  if (count === copies) return;
  copies = count;
  const length = e.read_copied(handle, 0, 0);
  if (!length) return;
  const ptr = e.blood_alloc(length, 1) >>> 0;
  e.read_copied(handle, ptr, length);
  const text = new TextDecoder().decode(new Uint8Array(e.memory.buffer, ptr, length));
  e.blood_free(ptr, length);
  shown.textContent = text;
  navigator.clipboard?.writeText(text);
}
// After the host's own handlers, inside the same user gesture.
for (const type of ['pointerup', 'click', 'keyup']) window.addEventListener(type, copyOnPress);
