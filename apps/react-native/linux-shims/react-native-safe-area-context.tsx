// A desktop window has no notch or home bar.
import type { ReactNode } from 'react';

const none = { top: 0, right: 0, bottom: 0, left: 0 };

export const useSafeAreaInsets = () => none;

export function SafeAreaProvider({ children }: { children?: ReactNode }) {
  return <>{children}</>;
}
