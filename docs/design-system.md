# Design system

One look across the app: indigo for trust, orange for launch energy, on a 4px grid,
in light and dark mode. Tokens: `src/theme/tokens.ts`. Shared components: `src/components/ui`.
Lint (`eslint.config.js`) and tests (`src/theme/*.test.ts`) enforce the rules below.

## Tokens

| What | Use | Never |
|---|---|---|
| Colour | `const { colors } = useTheme()`; `colors.text`, `colors.accentText`… | hex, `rgba(…)`, `palette.*` in screens |
| Spacing | `spacing.xs/sm/md/lg/xl/xxl/xxxl` = 4/8/12/16/24/32/48 | values off the 4px grid (2, 5, 6, 10, 22…) |
| Radius | `radius.sm/md/lg/xl/pill` | ad-hoc radii |
| Type | `<Text variant="metric/display/title/metricSmall/heading/body/button/bodySmall/label/caption/overline">` | raw `fontSize`, `lineHeight`, `fontWeight` |
| Motion | `motion.fast/base/slow` (150/200/250ms) for transitions; `motion.loop` for repeating; `motion.countUp` for score count-ups; `motion.spring`, `motion.pressSpring`, `motion.hopSpring` (a picture hopping when chosen); `motion.drift` / `motion.cloud` for slow floating; `motion.autoNext` before a screen moves on by itself | raw durations |
| Touch | `minTouch` (44); `iconSize.*` | targets under 44×44 (use `hitSlop` to reach 44 when the visual must be smaller) |

### Colour meanings

- `primary` (indigo): main actions, links, selected state. `primarySoft`: brand highlight panels.
- `primaryStrong`: only the filling part of a button that moves on by itself.
- `accent` (orange) is a **fill** (badges, stars, dots). For orange **text or icons** use `accentText` on `surface`, `background` or `accentSoft`.
- `success`, `warning`, `danger` are AA as text, each with a `…Soft` background.
- `warning` is for "needs attention, not an error": unfilled `[placeholders]`, near-limit counters.
- `textMuted` is AA on `background`, `surface` and `surfaceAlt`. Don't put it on `primarySoft` or other tinted panels; use `text` there.
- On the brand gradient use `onHero` / `onHeroMuted`, with `heroGlass` / `heroGlassBorder` for chips.
- `tokens.test.ts` checks every text pair above for WCAG AA (4.5:1) in both themes. Add a pair there when you introduce a new combination.

## Components

- `Text`: variants above; `muted`, `center`, `color`. Font scaling is capped at `maxFontScale` (1.6×), so layouts must still work at 1.6×: let text wrap, don't fix heights on text containers.
- `Button` (primary / secondary / ghost), `IconButton` (44pt, label required), `Chip` (static or pressable, tones).
- `Card` (outlined / soft / brand). Prefer it to hand-built `surface + border + radius` boxes.
- **Same on iOS and Android.** Use the app's `Spinner`, `Switch`, `Input` / `TextField`, `KeyboardArea`, `ConfirmSheet` and `shadow()`, never React Native's own versions: each phone draws those differently. Lint enforces it. One font, Inter, ships with the app; each weight is its own file, so never set `fontWeight` or `fontStyle`.
- `TitleBar`: back, centred title, one action. Every Stack gets it from `useStackOptions()`, the tabs from `screenHeader`; `Page` draws it itself.
- `Screen`: safe area, keyboard, scroll, max width. Any page that draws its own `SafeAreaView` takes its edges from `usePageEdges()`: a title bar or tab bar already keeps clear of the notch and home indicator, and doing it twice leaves an empty strip.

### Every screen has four states

| State | Component | Rules |
|---|---|---|
| Loading | `Skeleton` + `SkeletonBlock` / `SkeletonText` | Shaped like the content. No bare spinner for a whole screen. Spinners only inside buttons (`loading`). |
| Empty | `EmptyState` | Warm one-line why, one next step (`actionLabel` + `onAction`). |
| Error | `ErrorState` (whole screen/section) or `ErrorBanner` (inline, above a form) | Friendly text from `toFriendlyError`, never a raw message. Always offer **Try again** when retrying can help. |
| Success | the content | Confirm important actions: haptic `success`, a short message, or a visible change. |

### Emphasis in text (`RichText`)
`src/components/ui/rich-text.tsx` shows a small format (`supabase/functions/_shared/contracts/rich-text.ts`): `**bold**` for a key term or number, `==highlight==` for the one idea to remember, `` `code` `` for formulas, code and keys, `- ` and `1. ` lists, and code blocks. Sprint lessons, quiz explanations, the task and its feedback use it, and so do UI strings that mark their key part in bold (shown with `<RichText inline>`; screen-reader labels use `plainText`).
- Bold one key part of a line, not whole paragraphs. A highlight at most once per section.
- No underline: on a phone it reads as a link.
- Italics only for a small aside (e.g. "We kept what you'd written."); they are harder to read on small screens and in a second language.

## Logo

A magnifying glass (the hunt) whose lens is a briefcase (the job), with a tick in it (success).

- Only on the welcome and "building your profile" screens; the signed-in tabs don't show it (they have the banner space, `docs/banners.md`). `<Logo />` plays its story once, then rests. `<Logo loop />` is only for waiting screens. With Reduce Motion it is the finished logo, still.
- Shapes and timing: `src/components/ui/logo-motion.ts`. Still artwork: `assets/brand/logo.svg` (tile) and `logo-mark.svg` (no tile, for indigo backgrounds). The app icon, splash image and favicon in `assets/images` are drawn from the same shapes: change them together.
- Don't recolour, stretch or tilt it, and don't put the white mark on a light background.

## Pictures (`Art`)

47 small 3D pictures of our own, made by `tools/art/render.py` in the brand's indigo and orange. Never use another app's or a stock picture.

- `<Art name size />`, always decorative: the words beside it carry the meaning. `float` lets **one** picture per screen drift (the hero); `hop` makes it jump when its choice is picked. Both stay still under Reduce Motion.
- A new picture: add it to `render.py`, render it into `assets/art`, and list it in `art-images.ts`. A test keeps the three in step and the files small (30 KB each, 700 KB in all).
- `PictureTiles`: short choices (one or two words) as a grid. Longer choices with an explanation stay `ChoiceCard` rows. It drops a column by itself for large text.
- `Rocket` and `Confetti`: only when something is finished. `Confetti` bursts once and never loops.
- A screen may move on by itself only when the button shows the time running out, and never with a screen reader on or under Reduce Motion (`profile-ready.tsx`).
- Companies are shown by their initials, never by a logo.

## Motion

- Transitions 150–250ms (`motion.*`). Layout animations: `FadeIn.duration(motion.base)`, `FadeInDown.duration(motion.base).delay(i * motion.stagger)`.
- Reanimated respects the system **Reduce motion** setting for timing, spring and layout animations by default. Loops (`withRepeat`) must check `useReducedMotion()` and stay still. Don't use React Native's old `Animated` API.
- Haptics (`haptic.tap / success / error` from `components/ui/haptics`): tap on buttons (built into `Button`, `Chip`, `IconButton`), `success` on a finished save, score or match, `error` when an action fails.

## Accessibility

- Every tappable has `accessibilityRole` and a label (text inside counts). Icon-only → `IconButton`.
- State goes in `accessibilityState` (`selected`, `checked`, `disabled`, `busy`, `expanded`).
- Group a card into one stop (`accessible`) with a label that reads naturally, e.g. "Data Analyst, 67% fit".
- Decorative emoji and art: `accessibilityElementsHidden` + `importantForAccessibility="no-hide-descendants"`.
- Errors and async results: `accessibilityLiveRegion="polite"` (or `accessibilityRole="alert"`).
- Headings: `accessibilityRole="header"` on screen and section titles.

## Exempt

The résumé document (`src/features/resume/render/**`) has its own print styling: it is the same in light and dark mode and is measured in print units, so it doesn't use theme tokens.
