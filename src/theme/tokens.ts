import { Platform } from 'react-native';

// The LaunchPad design system. Rules and examples: docs/design-system.md.
// Screens use the semantic tokens below (colors.*, spacing.*, typography, motion),
// never raw hex values, raw font sizes or ad-hoc durations. Lint and
// src/theme/tokens.test.ts enforce this, including AA contrast for every text pair.

/** Brand palette. Indigo = trust and credibility; orange = launch energy. Only theme code reads this. */
export const palette = {
  indigo50: '#EEF0FF',
  indigo100: '#DDE1FF',
  indigo400: '#7C83F7',
  indigo500: '#5B5FEF',
  indigo600: '#4338CA',
  indigo700: '#3730A3',
  indigo900: '#1E1B4B',
  orange50: '#FFF4ED',
  orange100: '#FFE4D3',
  orange400: '#FF9A62',
  orange500: '#FF7A45',
  orange600: '#EA580C',
  orange700: '#C2410C',
  orange950: '#3B1A0A',
  green50: '#ECFDF3',
  green400: '#34D399',
  green500: '#16A34A',
  green700: '#15803D',
  green950: '#052E16',
  amber50: '#FFFBEB',
  amber400: '#FBBF24',
  amber700: '#B45309',
  amber950: '#3A2106',
  red50: '#FEF2F2',
  red400: '#F87171',
  red500: '#DC2626',
  red700: '#B91C1C',
  red950: '#450A0A',
  yellow400: '#FACC15',
  gray50: '#F8FAFC',
  gray100: '#F1F5F9',
  gray200: '#E2E8F0',
  gray300: '#CBD5E1',
  gray400: '#94A3B8',
  gray500: '#64748B',
  gray550: '#56657A',
  gray700: '#334155',
  gray800: '#1E293B',
  gray900: '#0F172A',
  gray950: '#0B1120',
  white: '#FFFFFF',
  black: '#000000',
} as const;

export type ColorTokens = {
  /** Screen background. */
  background: string;
  /** Cards, sheets, inputs. */
  surface: string;
  /** Tracks, chips, quiet panels. */
  surfaceAlt: string;
  border: string;
  /** Stronger border: focused inputs, dashed "add" outlines. */
  borderStrong: string;
  text: string;
  /** Secondary text. AA on background, surface and surfaceAlt. */
  textMuted: string;
  primary: string;
  /** A step stronger than primary: the part of a button that has filled up. */
  primaryStrong: string;
  /** Text and icons on a primary fill. */
  primaryText: string;
  primarySoft: string;
  /** Orange fill for badges, stars, dots. Not for text on light surfaces: use accentText. */
  accent: string;
  /** Orange that is AA as text on surface and accentSoft. */
  accentText: string;
  accentSoft: string;
  /** Positive state: text, icons and fills. AA as text. */
  success: string;
  successSoft: string;
  /** Needs attention but not an error: placeholders, near-limit counters. AA as text. */
  warning: string;
  warningSoft: string;
  danger: string;
  dangerSoft: string;
  /** Skeleton blocks. */
  skeleton: string;
  skeletonHighlight: string;
  /** Behind sheets and dialogs. */
  scrim: string;
  /** Brand gradient (welcome hero, logo, AI-working). White text on it is AA. */
  heroGradient: [string, string, string];
  /** The logo's tile, and the tick on it. The same in light and dark: it is the brand. */
  logoGradient: [string, string, string];
  logoTick: string;
  onHero: string;
  onHeroMuted: string;
  /** Translucent chip on the hero gradient. */
  heroGlass: string;
  heroGlassBorder: string;
  /** Celebration confetti. Decorative only. */
  confetti: readonly string[];
};

export const lightColors: ColorTokens = {
  background: palette.gray50,
  surface: palette.white,
  surfaceAlt: palette.gray100,
  border: palette.gray200,
  borderStrong: palette.gray300,
  text: palette.gray900,
  textMuted: palette.gray550,
  primary: palette.indigo600,
  primaryStrong: palette.indigo900,
  primaryText: palette.white,
  primarySoft: palette.indigo50,
  accent: palette.orange500,
  accentText: palette.orange700,
  accentSoft: palette.orange50,
  success: palette.green700,
  successSoft: palette.green50,
  warning: palette.amber700,
  warningSoft: palette.amber50,
  danger: palette.red700,
  dangerSoft: palette.red50,
  skeleton: palette.gray200,
  skeletonHighlight: palette.gray100,
  scrim: 'rgba(15, 23, 42, 0.45)',
  heroGradient: [palette.indigo700, palette.indigo600, palette.orange700],
  logoGradient: [palette.indigo500, palette.indigo600, palette.indigo700],
  logoTick: palette.orange400,
  onHero: palette.white,
  onHeroMuted: 'rgba(255, 255, 255, 0.96)',
  heroGlass: 'rgba(255, 255, 255, 0.08)',
  heroGlassBorder: 'rgba(255, 255, 255, 0.32)',
  confetti: [palette.indigo500, palette.orange500, palette.green500, palette.indigo400, palette.orange400, palette.yellow400],
};

export const darkColors: ColorTokens = {
  background: palette.gray950,
  surface: palette.gray900,
  surfaceAlt: palette.gray800,
  border: palette.gray700,
  borderStrong: palette.gray500,
  text: palette.gray50,
  textMuted: palette.gray400,
  primary: palette.indigo400,
  primaryStrong: palette.indigo100,
  primaryText: palette.gray950,
  primarySoft: palette.indigo900,
  accent: palette.orange400,
  accentText: palette.orange400,
  accentSoft: palette.orange950,
  success: palette.green400,
  successSoft: palette.green950,
  warning: palette.amber400,
  warningSoft: palette.amber950,
  danger: palette.red400,
  dangerSoft: palette.red950,
  skeleton: palette.gray800,
  skeletonHighlight: palette.gray700,
  scrim: 'rgba(0, 0, 0, 0.6)',
  heroGradient: [palette.indigo900, palette.indigo700, palette.orange700],
  logoGradient: [palette.indigo500, palette.indigo600, palette.indigo700],
  logoTick: palette.orange400,
  onHero: palette.white,
  onHeroMuted: 'rgba(255, 255, 255, 0.96)',
  heroGlass: 'rgba(255, 255, 255, 0.08)',
  heroGlassBorder: 'rgba(255, 255, 255, 0.22)',
  confetti: [palette.indigo400, palette.orange400, palette.green400, palette.indigo100, palette.orange500, palette.yellow400],
};

/** 4px grid. Every margin, padding and gap is one of these (or 0). */
export const spacing = { xs: 4, sm: 8, md: 12, lg: 16, xl: 24, xxl: 32, xxxl: 48 } as const;
export const radius = { sm: 8, md: 12, lg: 16, xl: 24, pill: 999 } as const;

/** Minimum touch target (Apple HIG 44pt; Android 48dp is met with hitSlop where needed). */
export const minTouch = 44;

/** Icon sizes. */
export const iconSize = { sm: 16, md: 20, lg: 24, xl: 32 } as const;

const FALLBACK = 'ui-sans-serif, system-ui, -apple-system, Segoe UI, Roboto, sans-serif';
/** Web lists what to use until the file has loaded; phones take exactly one name. */
const family = (name: string, fallback = FALLBACK) => (Platform.OS === 'web' ? `${name}, ${fallback}` : name);

/**
 * One font on every phone, instead of San Francisco on iOS and whatever the maker chose on Android, so
 * lines are the same width and wrap at the same word. Each weight is its own file (fonts.ts): Android
 * smears a regular file to fake bold, so never add `fontWeight` or `fontStyle` to these.
 */
export const fonts = {
  regular: family('Inter_400Regular'),
  italic: family('Inter_400Regular_Italic'),
  semibold: family('Inter_600SemiBold'),
  bold: family('Inter_700Bold'),
  heavy: family('Inter_800ExtraBold'),
  /** Formulas, code and keyboard keys inside text. */
  mono: family('JetBrainsMono_400Regular', 'ui-monospace, SFMono-Regular, Menlo, Consolas, monospace'),
} as const;

/** Bold for a key word inside running text (RichText). */
export const emphasis = { fontFamily: fonts.bold } as const;

export const typography = {
  /** Big numbers: scores and percentages in rings. */
  metric: { fontSize: 40, lineHeight: 44, fontFamily: fonts.heavy },
  display: { fontSize: 34, lineHeight: 40, fontFamily: fonts.heavy },
  title: { fontSize: 26, lineHeight: 32, fontFamily: fonts.bold },
  /** Smaller numbers: badges and inline scores. */
  metricSmall: { fontSize: 22, lineHeight: 28, fontFamily: fonts.heavy },
  heading: { fontSize: 20, lineHeight: 28, fontFamily: fonts.bold },
  body: { fontSize: 16, lineHeight: 24, fontFamily: fonts.regular },
  /** Button and tab labels. */
  button: { fontSize: 16, lineHeight: 24, fontFamily: fonts.semibold },
  bodySmall: { fontSize: 14, lineHeight: 20, fontFamily: fonts.regular },
  label: { fontSize: 14, lineHeight: 20, fontFamily: fonts.semibold },
  caption: { fontSize: 13, lineHeight: 18, fontFamily: fonts.regular },
  /** Bottom tab names, under their icons. */
  tab: { fontSize: 11, lineHeight: 14, fontFamily: fonts.semibold },
  /** Small capitals above a group: "MISSING (7)". */
  overline: { fontSize: 12, lineHeight: 16, fontFamily: fonts.bold, letterSpacing: 0.8, textTransform: 'uppercase' },
} as const;

export type TypographyVariant = keyof typeof typography;

/**
 * Motion. Transitions are 150-250ms. Loops (skeleton shimmer, progress pulses) use
 * `loop`. Reanimated honours the system "reduce motion" setting for every timing,
 * spring and layout animation by default (ReduceMotion.System); see docs/design-system.md.
 */
export const motion = {
  fast: 150,
  base: 200,
  slow: 250,
  /** Delay between items in a list that animates in. */
  stagger: 40,
  /** One cycle of a repeating animation. */
  loop: 1200,
  /** One turn of a spinner. */
  spin: 800,
  /** Count-up of a score or ring fill. */
  countUp: 700,
  /** Half a cycle of a picture that floats. */
  drift: 1800,
  /** A cloud passing the rocket, top to bottom. */
  cloud: 6000,
  /** A screen that moves on by itself, unless tapped first. */
  autoNext: 6000,
  /** The logo's story, played once. */
  logo: 2000,
  spring: { damping: 18, stiffness: 220 },
  pressSpring: { damping: 15, stiffness: 400 },
  /** A chosen picture landing after its hop. */
  hopSpring: { damping: 7, stiffness: 260 },
} as const;

/** Content never stretches wider than this on tablets and web. */
export const maxContentWidth = 480;

/** Largest Dynamic Type / font scale we lay out for; beyond this, text stops growing. */
export const maxFontScale = 1.6;

/** Tab names sit five across: they grow less, and shrink to fit rather than cut off. */
export const tabMaxFontScale = 1.3;

/** Tab bar height above the home indicator: room for the icon and a name at the largest text size. */
export const tabBarHeight = 60;

/** Title bar height below the status bar. */
export const titleBarHeight = 52;
