// UTF-8 both ways: QuickJS has neither `TextEncoder` nor `TextDecoder`.
export function encodeUtf8(text: string): Uint8Array {
  const raw = unescape(encodeURIComponent(text));
  const bytes = new Uint8Array(raw.length);
  for (let i = 0; i < raw.length; i++) bytes[i] = raw.charCodeAt(i);
  return bytes;
}

// Invalid bytes become U+FFFD, as in the browser's decoder.
export function decodeUtf8(bytes: Uint8Array): string {
  const parts: string[] = [];
  let points: number[] = [];
  for (let i = 0; i < bytes.length; ) {
    const first = bytes[i]!;
    const extra = first < 0x80 ? 0 : first < 0xc2 ? -1 : first < 0xe0 ? 1
      : first < 0xf0 ? 2 : first < 0xf5 ? 3 : -1;
    let point = extra <= 0 ? first : first & (0x3f >> extra);
    let size = 1;
    while (size <= extra && ((bytes[i + size] ?? 0) & 0xc0) === 0x80) {
      point = (point << 6) | (bytes[i + size]! & 0x3f);
      size++;
    }
    const least = [0, 0x80, 0x800, 0x10000][extra] ?? 0;
    const bad = extra < 0 || size <= extra || point < least || point > 0x10ffff ||
      (point >= 0xd800 && point < 0xe000);
    points.push(bad ? 0xfffd : point);
    i += size;
    if (points.length >= 8192) {
      parts.push(String.fromCodePoint(...points));
      points = [];
    }
  }
  parts.push(String.fromCodePoint(...points));
  return parts.join("");
}
