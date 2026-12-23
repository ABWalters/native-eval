// Colours from spec/tokens.json; type from spec/tokens.md (light theme only).
import tokens from '../../../spec/tokens.json';

export const c = tokens.color;

export const font = {
  ui: 'Inter_400Regular',
  uiMedium: 'Inter_500Medium',
  uiSemi: 'Inter_600SemiBold',
  uiBold: 'Inter_700Bold',
  mono: 'JetBrainsMono_400Regular',
  monoMedium: 'JetBrainsMono_500Medium',
} as const;

export const gutter = 20;
