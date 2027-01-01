// The logo as a component: one picture for screen readers, drawn straight on the screen (no tile)
// from the shapes in logo-motion.ts, in the colours of what it sits on. SVG shapes have no role
// or name, so they are found by their native type. Reanimated's stand-in runs no animation;
// drawn-reanimated draws each shape with its animated props for the frame the logo is on, as the
// phone would at that moment.
import { render, screen } from '@testing-library/react-native';
import { processColor } from 'react-native';
import type { TestInstance } from 'test-renderer';
import { darkColors, lightColors } from '@/theme/tokens';
import { LOGO_ASPECT, LOGO_BADGE, LOGO_BOUNDS, LOGO_FEATHER_STROKE, LOGO_FEATHERS, LOGO_LETTER, LOGO_LETTER_STROKE } from './logo-motion';
import { Logo } from './logo';

// Named mock… so Jest lets the stand-ins read them.
let mockReduceMotion = false;
let mockScheme: 'light' | 'dark' = 'light';
jest.mock('react-native-reanimated', () => jest.requireActual('@/lib/testing/drawn-reanimated').drawnReanimated(() => mockReduceMotion));
jest.mock('react-native/Libraries/Utilities/useColorScheme', () => ({ __esModule: true, default: () => mockScheme }));

beforeEach(() => {
  mockReduceMotion = false;
  mockScheme = 'light';
});

/** The shapes inside the logo: the feathers, the badge and the A. */
function shapes() {
  const paths = screen.container.queryAll((i) => i.type === 'RNSVGPath');
  const letter = paths.find((p) => p.props.d === LOGO_LETTER) as TestInstance;
  const [badge] = screen.container.queryAll((i) => i.type === 'RNSVGCircle');
  return { feathers: paths.filter((p) => p !== letter), badge, letter };
}
const colour = (shape: TestInstance, prop: 'stroke' | 'fill') => shape.props[prop]?.payload;

it('is one picture, named for screen readers, as wide as asked and as tall as the mark', async () => {
  await render(<Logo width={168} />);
  const logo = screen.getByRole('image', { name: 'Aspirole logo' });
  expect(logo).toHaveStyle({ width: 168, height: 168 / LOGO_ASPECT });
});

it('draws only the mark, edge to edge, with no tile or frame round it', async () => {
  await render(<Logo />);
  expect(screen.container.queryAll((i) => i.type === 'RNSVGRect')).toHaveLength(0);
  const [svg] = screen.container.queryAll((i) => i.type === 'RNSVGSvgView');
  expect(svg.props).toMatchObject({ minX: LOGO_BOUNDS.x, minY: LOGO_BOUNDS.y, vbWidth: LOGO_BOUNDS.width, vbHeight: LOGO_BOUNDS.height });
});

it('draws the eight feathers, the badge and the A from the shared shapes', async () => {
  await render(<Logo />);
  const { feathers, badge, letter } = shapes();
  expect(feathers.map((f) => f.props.d)).toEqual(LOGO_FEATHERS.map((f) => f.d));
  feathers.forEach((f, i) => {
    expect(f.props.strokeWidth).toBe(LOGO_FEATHER_STROKE);
    // The dash is as long as the feather, so it can be drawn out from the root.
    expect(f.props.strokeDasharray).toEqual([LOGO_FEATHERS[i].length, LOGO_FEATHERS[i].length]);
  });
  expect(badge.props).toMatchObject({ cx: LOGO_BADGE.cx, cy: LOGO_BADGE.cy });
  expect(letter.props.strokeWidth).toBe(LOGO_LETTER_STROKE);
});

describe('its colours follow what it sits on', () => {
  const expectColours = (wings: string, badgeFill: string) => {
    const { feathers, badge, letter } = shapes();
    feathers.forEach((f) => expect(colour(f, 'stroke')).toBe(processColor(wings)));
    expect(colour(badge, 'fill')).toBe(processColor(badgeFill));
    expect(colour(letter, 'stroke')).toBe(processColor('#FFFFFF'));
  };

  it('on a light page: indigo wings and the deep orange badge', async () => {
    await render(<Logo />);
    expectColours(lightColors.logoWings, lightColors.logoBadge);
    expect([lightColors.logoWings, lightColors.logoBadge]).toEqual(['#4338CA', '#EA580C']);
  });

  it('on a dark page: white wings and the orange badge', async () => {
    mockScheme = 'dark';
    await render(<Logo />);
    expectColours(darkColors.logoWings, darkColors.logoBadge);
    expect([darkColors.logoWings, darkColors.logoBadge]).toEqual(['#FFFFFF', '#FF7A45']);
  });

  it.each(['light', 'dark'] as const)('on the brand gradient (%s theme): white wings and the orange badge', async (scheme) => {
    mockScheme = scheme;
    await render(<Logo on="hero" />);
    expectColours('#FFFFFF', '#FF7A45');
  });
});

it('starts with nothing drawn, ready to play its story', async () => {
  await render(<Logo />);
  const { feathers, badge, letter } = shapes();
  feathers.forEach((f, i) => expect(f.props).toMatchObject({ strokeDashoffset: LOGO_FEATHERS[i].length, strokeOpacity: 0 }));
  expect(badge.props.r).toBe(0);
  expect(letter.props.strokeOpacity).toBe(0);
});

it('with Reduce Motion on, is the finished logo straight away', async () => {
  mockReduceMotion = true;
  await render(<Logo loop />);
  const { feathers, badge, letter } = shapes();
  feathers.forEach((f) => {
    // Fully drawn: no dash offset (react-native-svg sends an offset of 0 as none at all).
    expect(f.props.strokeDashoffset ?? 0).toBe(0);
    expect(f.props.strokeOpacity).toBe(1);
  });
  expect(badge.props.r).toBeCloseTo(LOGO_BADGE.r, 6);
  expect(letter.props.strokeOpacity).toBe(1);
});
