// Expo's font loader has no Linux native side. GTK finds the fonts through fontconfig
// (see linux/fonts.conf), so there is nothing to load.
export function useFonts(_map: Record<string, unknown>): [boolean, null] {
  return [true, null];
}
