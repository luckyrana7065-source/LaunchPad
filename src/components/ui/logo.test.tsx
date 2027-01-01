// The logo as a component: one picture for screen readers, drawn from the shapes in
// logo-motion.ts, in the theme's colours. SVG shapes have no role or name, so they are found by
// their native type. Reanimated's stand-in runs no animation; drawn-reanimated draws each shape
// with its animated props for the frame the logo is on, as the phone would at that moment.
import { render, screen } from '@testing-library/react-native';
import { processColor } from 'react-native';
import type { TestInstance } from 'test-renderer';
import { lightColors } from '@/theme/tokens';
import { LOGO_BADGE, LOGO_FEATHER_STROKE, LOGO_FEATHERS, LOGO_LETTER, LOGO_LETTER_STROKE } from './logo-motion';
import { Logo } from './logo';

// Named mock… so Jest lets the stand-in read it.
let mockReduceMotion = false;
jest.mock('react-native-reanimated', () => jest.requireActual('@/lib/testing/drawn-reanimated').drawnReanimated(() => mockReduceMotion));

beforeEach(() => {
  mockReduceMotion = false;
});

/** The shapes inside the logo: the feathers, the badge and the A. */
function shapes() {
  const paths = screen.container.queryAll((i) => i.type === 'RNSVGPath');
  const letter = paths.find((p) => p.props.d === LOGO_LETTER) as TestInstance;
  const [badge] = screen.container.queryAll((i) => i.type === 'RNSVGCircle');
  return { feathers: paths.filter((p) => p !== letter), badge, letter };
}
const colour = (shape: TestInstance, prop: 'stroke' | 'fill') => shape.props[prop]?.payload;

it('is one picture, named for screen readers, at the size asked for', async () => {
  await render(<Logo size={96} />);
  const logo = screen.getByRole('image', { name: 'Aspirole logo' });
  expect(logo).toHaveStyle({ width: 96, height: 96 });
});

it('draws the eight feathers, the badge and the A from the shared shapes, placed as on the app icon', async () => {
  await render(<Logo />);
  const { feathers, badge, letter } = shapes();
  expect(feathers.map((f) => f.props.d)).toEqual(LOGO_FEATHERS.map((f) => f.d));
  feathers.forEach((f, i) => {
    expect(colour(f, 'stroke')).toBe(processColor(lightColors.onHero));
    expect(f.props.strokeWidth).toBe(LOGO_FEATHER_STROKE);
    // The dash is as long as the feather, so it can be drawn out from the root.
    expect(f.props.strokeDasharray).toEqual([LOGO_FEATHERS[i].length, LOGO_FEATHERS[i].length]);
  });
  expect(badge.props).toMatchObject({ cx: LOGO_BADGE.cx, cy: LOGO_BADGE.cy });
  expect(colour(badge, 'fill')).toBe(processColor(lightColors.logoDot));
  expect(colour(letter, 'stroke')).toBe(processColor(lightColors.onHero));
  expect(letter.props.strokeWidth).toBe(LOGO_LETTER_STROKE);
  // Placed as on the app icon: translate(8 8) scale(0.84).
  const placed = screen.container.queryAll((i) => i.type === 'RNSVGGroup' && String(i.props.matrix) === '0.84,0,0,0.84,8,8');
  expect(placed).toHaveLength(1);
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
