// Shadows differ by platform: web uses boxShadow, iOS and Android use shadow* and elevation.
import { Platform, type ViewStyle } from 'react-native';

export function shadow(offsetY: number, blur: number, alpha: number): ViewStyle {
  if (Platform.OS === 'web') {
    return { boxShadow: `0px ${offsetY}px ${blur}px rgba(0, 0, 0, ${alpha})` } as ViewStyle;
  }
  return {
    shadowColor: '#000',
    shadowOffset: { width: 0, height: offsetY },
    shadowOpacity: alpha,
    shadowRadius: blur / 2,
    elevation: 3,
  };
}
