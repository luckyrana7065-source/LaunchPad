import { Platform } from 'react-native';

// The Aspirole design system: professional blue on warm paper grey. Rules: docs/design-system.md.
// Screens use the semantic tokens below (colors.*, spacing.*, typography, motion),
// never raw hex values, raw font sizes or ad-hoc durations. Lint and
// src/theme/tokens.test.ts enforce this, including AA contrast for every text pair.

/**
 * Brand palette. Professional blue (trust, the colour people know from job sites) on warm paper grey,
 * with orange kept for the logo, badges and streaks. Only theme code reads this.
 */
export const palette = {
  blue50: '#EAF3FC',
  blue100: '#D3E6FA',
  blue300: '#8CC2F5',
  blue400: '#71B7FB',
  blue500: '#378FE9',
  blue600: '#0A66C2',
  blue700: '#0A4F9C',
  blue800: '#004182',
  blue900: '#0B2E5C',
  blue950: '#06213F',
  blueNight: '#16304D',
  blueBright: '#1A73CF',
  blueDeep: '#0A5AAE',
  blueSky: '#5AA9F5',
  orange50: '#FFF4ED',
  orange400: '#FF9A62',
  orange500: '#FF7A45',
  /** The brand kit's deep orange: the logo's badge on light backgrounds, where plain orange is too faint. */
  orange600: '#EA580C',
  orange700: '#C2410C',
  orange950: '#3B1A0A',
  green50: '#E7F5EC',
  green400: '#34D399',
  green500: '#16A34A',
  green700: '#057642',
  green950: '#062A1A',
  amber50: '#FDF4E3',
  amber400: '#FBBF24',
  amber700: '#915907',
  amber950: '#33240A',
  red50: '#FDEDED',
  red400: '#F87171',
  red700: '#CC1016',
  red950: '#3A1212',
  yellow400: '#FACC15',
  paper: '#F4F2EE',
  paperDeep: '#E8E6E2',
  paperSoft: '#F2F0EC',
  mist: '#EEF3F8',
  line: '#E2E0DC',
  lineStrong: '#C7C5C1',
  ink: '#191919',
  inkMuted: '#5F5F5F',
  night: '#0E1013',
  nightSurface: '#1B1F23',
  nightRaised: '#272C31',
  nightLine: '#33393F',
  nightLineStrong: '#5A626B',
  nightText: '#E9EBED',
  nightMuted: '#A7AFB7',
  nightInk: '#0B1B2B',
  white: '#FFFFFF',
  black: '#000000',
  /** The brand kit's logo colour (assets/brand/aspirole): only the logo uses it. */
  brandIndigo: '#4338CA',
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
  /** A main button's fill, top to bottom: a little light on top so it looks pressable. primaryText is AA on both. */
  primaryGradient: [string, string];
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
  /** Brand gradient, deep navy to blue (welcome hero, Home’s hero card, AI-working). White text on it is AA. */
  heroGradient: [string, string, string];
  /**
   * The logo, drawn straight on the screen in the brand kit's colours (assets/brand/aspirole):
   * its wings and badge on the page (indigo and deep orange on light, white and orange on dark),
   * its badge on the brand gradient (the wings are onHero there), and the A on the badge.
   */
  logoWings: string;
  logoBadge: string;
  logoOnHeroBadge: string;
  logoLetter: string;
  onHero: string;
  onHeroMuted: string;
  /** Blue text on a white (onHero) button that sits on the hero gradient. */
  heroActionText: string;
  /** Translucent chip on the hero gradient. */
  heroGlass: string;
  heroGlassBorder: string;
  /** Celebration confetti. Decorative only. */
  confetti: readonly string[];
};

export const lightColors: ColorTokens = {
  background: palette.paper,
  surface: palette.white,
  surfaceAlt: palette.mist,
  border: palette.line,
  borderStrong: palette.lineStrong,
  text: palette.ink,
  textMuted: palette.inkMuted,
  primary: palette.blue600,
  primaryStrong: palette.blue800,
  primaryText: palette.white,
  primaryGradient: [palette.blueBright, palette.blueDeep],
  primarySoft: palette.blue50,
  accent: palette.orange500,
  accentText: palette.orange700,
  accentSoft: palette.orange50,
  success: palette.green700,
  successSoft: palette.green50,
  warning: palette.amber700,
  warningSoft: palette.amber50,
  danger: palette.red700,
  dangerSoft: palette.red50,
  skeleton: palette.paperDeep,
  skeletonHighlight: palette.paperSoft,
  scrim: 'rgba(0, 0, 0, 0.5)',
  heroGradient: [palette.blue900, palette.blue700, palette.blue600],
  logoWings: palette.brandIndigo,
  logoBadge: palette.orange600,
  logoOnHeroBadge: palette.orange500,
  logoLetter: palette.white,
  onHero: palette.white,
  onHeroMuted: 'rgba(255, 255, 255, 0.96)',
  heroActionText: palette.blue600,
  heroGlass: 'rgba(255, 255, 255, 0.10)',
  heroGlassBorder: 'rgba(255, 255, 255, 0.28)',
  confetti: [palette.blue500, palette.orange500, palette.green500, palette.blue300, palette.orange400, palette.yellow400],
};

export const darkColors: ColorTokens = {
  background: palette.night,
  surface: palette.nightSurface,
  surfaceAlt: palette.nightRaised,
  border: palette.nightLine,
  borderStrong: palette.nightLineStrong,
  text: palette.nightText,
  textMuted: palette.nightMuted,
  primary: palette.blue400,
  primaryStrong: palette.blue100,
  primaryText: palette.nightInk,
  primaryGradient: [palette.blue300, palette.blueSky],
  primarySoft: palette.blueNight,
  accent: palette.orange400,
  accentText: palette.orange400,
  accentSoft: palette.orange950,
  success: palette.green400,
  successSoft: palette.green950,
  warning: palette.amber400,
  warningSoft: palette.amber950,
  danger: palette.red400,
  dangerSoft: palette.red950,
  skeleton: palette.nightRaised,
  skeletonHighlight: palette.nightLine,
  scrim: 'rgba(0, 0, 0, 0.6)',
  heroGradient: [palette.blue950, palette.blue900, palette.blue700],
  logoWings: palette.white,
  logoBadge: palette.orange500,
  logoOnHeroBadge: palette.orange500,
  logoLetter: palette.white,
  onHero: palette.white,
  onHeroMuted: 'rgba(255, 255, 255, 0.96)',
  heroActionText: palette.blue700,
  heroGlass: 'rgba(255, 255, 255, 0.10)',
  heroGlassBorder: 'rgba(255, 255, 255, 0.22)',
  confetti: [palette.blue400, palette.orange400, palette.green400, palette.blue100, palette.orange500, palette.yellow400],
};

/** 4px grid. Every margin, padding and gap is one of these (or 0). */
export const spacing = { xs: 4, sm: 8, md: 12, lg: 16, xl: 24, xxl: 32, xxxl: 48 } as const;
/** Calm corners: cards 16, inputs and tiles 12, small marks 8; buttons and chips are pills. */
export const radius = { sm: 8, md: 12, lg: 12, xl: 16, pill: 999 } as const;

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

/**
 * A calm scale, nothing shouting and nothing tiny: 12 at the smallest (tab names, small capitals),
 * 15 for reading, 28 at the largest. Headings are bold, labels semibold.
 */
export const typography = {
  /** Big numbers: scores and percentages in rings. */
  metric: { fontSize: 32, lineHeight: 38, fontFamily: fonts.heavy },
  display: { fontSize: 28, lineHeight: 34, fontFamily: fonts.bold },
  title: { fontSize: 22, lineHeight: 28, fontFamily: fonts.bold },
  /** Smaller numbers: badges and inline scores. */
  metricSmall: { fontSize: 20, lineHeight: 26, fontFamily: fonts.bold },
  heading: { fontSize: 17, lineHeight: 24, fontFamily: fonts.bold },
  body: { fontSize: 15, lineHeight: 22, fontFamily: fonts.regular },
  /** Button and tab labels. */
  button: { fontSize: 15, lineHeight: 22, fontFamily: fonts.semibold },
  bodySmall: { fontSize: 14, lineHeight: 20, fontFamily: fonts.regular },
  label: { fontSize: 14, lineHeight: 20, fontFamily: fonts.semibold },
  caption: { fontSize: 13, lineHeight: 18, fontFamily: fonts.regular },
  /** Bottom tab names, under their icons. */
  tab: { fontSize: 12, lineHeight: 16, fontFamily: fonts.semibold },
  /** Small capitals above a group: "MISSING (7)". */
  overline: { fontSize: 12, lineHeight: 16, fontFamily: fonts.bold, letterSpacing: 0.6, textTransform: 'uppercase' },
} as const;

export type TypographyVariant = keyof typeof typography;

/**
 * Motion. Transitions are 150-250ms. Loops (skeleton shimmer, progress pulses) use
 * `loop`. Reanimated honours the system "reduce motion" setting for every timing
 * and layout animation by default (ReduceMotion.System); see docs/design-system.md.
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
  /** A quiz answer's picture drawing itself in, once, as the question opens. */
  scene: 900,
  /** An activity card acting out its activity, once, as it comes to the top of the pile. */
  story: 1800,
  /** Half a cycle of a picture that floats. */
  drift: 1800,
  /** A cloud passing the rocket, top to bottom. */
  cloud: 6000,
  /** A screen that moves on by itself, unless tapped first. */
  autoNext: 6000,
  /** The logo's story, played once. */
  logo: 2000,
  // No springs: they overshoot, which reads as jumpy. Eased timings are in components/ui/calm-motion.ts.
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
