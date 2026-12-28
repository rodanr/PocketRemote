// Modern Black & Modern White design system with Electric Indigo lead accent.
// Supports System, Dark (obsidian) and Light (porcelain) modes across the entire app.
import { createContext, createElement, useContext, type ReactNode } from 'react';
import { useColorScheme } from 'react-native';
import type { ThemePreference } from './trackpad/pointer';

export interface Palette {
  dark: boolean;
  ground: string;
  surface: string;
  surfacePressed: string;
  panel: string;
  trackpad: string;
  groove: string;
  rim: string;
  rimStrong: string;
  outline: string;
  hairline: string;
  text: string;
  textMuted: string;
  accent: string;
  accentPressed: string;
  accentBorder: string;
  accentSoft: string;
  onAccent: string;
  ok: string;
  okSoft: string;
  danger: string;
  dangerSoft: string;
  dangerBorder: string;
  scrim: string;
}

export const darkPalette: Palette = {
  dark: true,
  ground: '#121215',
  surface: '#212127',
  surfacePressed: '#2C2C34',
  panel: '#19191E',
  trackpad: '#18181D',
  groove: '#0E0E12',
  rim: '#32323C',
  rimStrong: '#42424F',
  outline: '#42424F',
  hairline: '#282830',
  text: '#ECEDF0',
  textMuted: '#8E8E9A',
  accent: '#5B5FE8',
  accentPressed: '#4E52D6',
  accentBorder: '#5B5FE8',
  accentSoft: 'rgba(91, 95, 232, 0.16)',
  onAccent: '#FFFFFF',
  ok: '#30D158',
  okSoft: 'rgba(48, 209, 88, 0.14)',
  danger: '#FF5C70',
  dangerSoft: 'rgba(255, 92, 112, 0.14)',
  dangerBorder: 'rgba(255, 92, 112, 0.45)',
  scrim: 'rgba(18, 18, 21, 0.78)',
};

export const lightPalette: Palette = {
  dark: false,
  ground: '#F5F5F7',
  surface: '#FFFFFF',
  surfacePressed: '#ECECF2',
  panel: '#FFFFFF',
  trackpad: '#EBEBF0',
  groove: '#E5E5EC',
  rim: '#D5D5DF',
  rimStrong: '#C0C0CE',
  outline: '#C0C0CE',
  hairline: '#E5E5EA',
  text: '#1D1D1F',
  textMuted: '#6E6E73',
  accent: '#4F46E5',
  accentPressed: '#4338CA',
  accentBorder: '#4F46E5',
  accentSoft: 'rgba(79, 70, 229, 0.11)',
  onAccent: '#FFFFFF',
  ok: '#1F9D55',
  okSoft: 'rgba(31, 157, 85, 0.12)',
  danger: '#D92D48',
  dangerSoft: 'rgba(217, 45, 72, 0.10)',
  dangerBorder: 'rgba(217, 45, 72, 0.40)',
  scrim: 'rgba(29, 29, 31, 0.42)',
};

/** Default palette reference (dark); components should read live colors from `useTheme()`. */
export const color = darkPalette;

/** Manrope (free, OFL), loaded in App.tsx. One family per weight, because Android ignores fontWeight for custom fonts. */
export const font = {
  regular: 'Manrope_400Regular',
  medium: 'Manrope_500Medium',
  semibold: 'Manrope_600SemiBold',
} as const;

/** One 8 dp rhythm. */
export const space = { xs: 4, s: 8, m: 16, l: 24 } as const;
export const radius = { s: 12, m: 16, l: 20, pill: 28 } as const;
/** Minimum touch target (dp). */
export const TARGET = 48;

export function makeType(c: Palette) {
  return {
    title: { fontSize: 18, fontWeight: '600' as const, color: c.text },
    body: { fontSize: 15, color: c.text, fontFamily: font.regular },
    label: { fontSize: 12, fontWeight: '600' as const, letterSpacing: 0.6, color: c.textMuted, textTransform: 'uppercase' as const },
    code: { fontSize: 44, fontWeight: '600' as const, letterSpacing: 3, color: c.accent, fontVariant: ['tabular-nums' as const] },
  };
}

export const type = makeType(darkPalette);

const ThemeContext = createContext<Palette>(darkPalette);

export function ThemeProvider({ preference, children }: { preference: ThemePreference; children: ReactNode }) {
  const system = useColorScheme();
  const isDark = preference === 'dark' || (preference === 'system' && system !== 'light');
  return createElement(ThemeContext.Provider, { value: isDark ? darkPalette : lightPalette }, children);
}

export function useTheme(): Palette {
  return useContext(ThemeContext);
}
