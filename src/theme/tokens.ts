import { Platform } from 'react-native';

/** Brand palette. Indigo = trust and credibility; orange = launch energy. */
export const palette = {
  indigo50: '#EEF0FF',
  indigo100: '#DDE1FF',
  indigo400: '#7C83F7',
  indigo500: '#5B5FEF',
  indigo600: '#4338CA',
  indigo900: '#1E1B4B',
  orange400: '#FF9A62',
  orange500: '#FF7A45',
  green500: '#16A34A',
  green400: '#34D399',
  red500: '#DC2626',
  red400: '#F87171',
  gray50: '#F8FAFC',
  gray100: '#F1F5F9',
  gray200: '#E2E8F0',
  gray400: '#94A3B8',
  gray500: '#64748B',
  gray700: '#334155',
  gray800: '#1E293B',
  gray900: '#0F172A',
  gray950: '#0B1120',
  white: '#FFFFFF',
} as const;

export type ColorTokens = {
  background: string;
  surface: string;
  surfaceAlt: string;
  border: string;
  text: string;
  textMuted: string;
  primary: string;
  primaryText: string;
  primarySoft: string;
  accent: string;
  success: string;
  danger: string;
  dangerSoft: string;
  heroGradient: [string, string, string];
};

export const lightColors: ColorTokens = {
  background: palette.gray50,
  surface: palette.white,
  surfaceAlt: palette.gray100,
  border: palette.gray200,
  text: palette.gray900,
  textMuted: palette.gray500,
  primary: palette.indigo600,
  primaryText: palette.white,
  primarySoft: palette.indigo50,
  accent: palette.orange500,
  success: palette.green500,
  danger: palette.red500,
  dangerSoft: '#FEE2E2',
  heroGradient: [palette.indigo600, palette.indigo500, palette.orange400],
};

export const darkColors: ColorTokens = {
  background: palette.gray950,
  surface: palette.gray900,
  surfaceAlt: palette.gray800,
  border: palette.gray700,
  text: palette.gray50,
  textMuted: palette.gray400,
  primary: palette.indigo400,
  primaryText: palette.gray950,
  primarySoft: '#1E1B4B',
  accent: palette.orange400,
  success: palette.green400,
  danger: palette.red400,
  dangerSoft: '#450A0A',
  heroGradient: [palette.indigo900, palette.indigo600, palette.orange500],
};

export const spacing = { xs: 4, sm: 8, md: 12, lg: 16, xl: 24, xxl: 32, xxxl: 48 } as const;
export const radius = { sm: 8, md: 12, lg: 16, xl: 24, pill: 999 } as const;

export const fontFamily = Platform.select({
  web: 'Inter, ui-sans-serif, system-ui, -apple-system, Segoe UI, Roboto, sans-serif',
  default: undefined,
});

export const typography = {
  display: { fontSize: 34, lineHeight: 40, fontWeight: '800' },
  title: { fontSize: 26, lineHeight: 32, fontWeight: '700' },
  heading: { fontSize: 20, lineHeight: 26, fontWeight: '700' },
  body: { fontSize: 16, lineHeight: 24, fontWeight: '400' },
  label: { fontSize: 14, lineHeight: 20, fontWeight: '600' },
  caption: { fontSize: 13, lineHeight: 18, fontWeight: '400' },
} as const;

export type TypographyVariant = keyof typeof typography;

/** Content never stretches wider than this on tablets and web. */
export const maxContentWidth = 480;
