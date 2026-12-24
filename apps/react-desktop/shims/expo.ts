// `expo-font`, `expo-status-bar`, the font packages and `react-native-safe-area-context`: the
// host loads the fonts itself, and a desktop window has no status bar or insets.
import type { ReactNode } from "react";

export const useFonts = (_fonts: object) => [true] as const;
export const StatusBar = () => null;
export const SafeAreaProvider = ({ children }: { children: ReactNode }) => children;
export const useSafeAreaInsets = () => ({ top: 0, right: 0, bottom: 0, left: 0 });
export const Inter_400Regular = 0;
export const Inter_500Medium = 0;
export const Inter_600SemiBold = 0;
export const Inter_700Bold = 0;
export const JetBrainsMono_400Regular = 0;
export const JetBrainsMono_500Medium = 0;
