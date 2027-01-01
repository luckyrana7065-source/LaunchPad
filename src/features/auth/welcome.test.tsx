// The welcome screen as a person first meets it: the logo at the top, straight on the brand
// gradient with no tile, named once for screen readers, then the headline and the ways to sign in.
// The logo is the app's own, drawn from the shared shapes; only the router, Supabase and the
// sign-in providers are stand-ins.
import { screen } from '@testing-library/react-native';
import { processColor } from 'react-native';
import { LOGO_ASPECT, LOGO_BADGE, LOGO_FEATHERS } from '@/components/ui/logo-motion';
import { renderScreen } from '@/lib/testing/render-screen';
import { Welcome } from './welcome';

jest.mock('@/lib/supabase', () => jest.requireActual('@/lib/testing/fake-supabase'));
jest.mock('expo-router', () => ({ router: { push: jest.fn(), back: jest.fn() } }));
// Signing in through the browser and Apple, as in auth-actions.test.ts: not used here.
jest.mock('expo-apple-authentication', () => ({}));
jest.mock('expo-auth-session', () => ({ makeRedirectUri: () => 'naukriswitch://auth/callback' }));
jest.mock('expo-web-browser', () => ({ maybeCompleteAuthSession: () => {} }));
// Named mock… so Jest lets the stand-in read it.
let mockReduceMotion = false;
jest.mock('react-native-reanimated', () => jest.requireActual('@/lib/testing/drawn-reanimated').drawnReanimated(() => mockReduceMotion));

beforeEach(() => {
  mockReduceMotion = false;
});

/** The feathers the logo draws, and its badge, as the native drawing gets them. */
function wings() {
  const logo = screen.getByRole('image', { name: 'Aspirole logo' });
  const feathers = logo.queryAll((i) => i.type === 'RNSVGPath' && LOGO_FEATHERS.some((f) => f.d === i.props.d));
  const [badge] = logo.queryAll((i) => i.type === 'RNSVGCircle');
  return { feathers, badge };
}

it('opens on the logo with its wings, then the headline and the ways to sign in', async () => {
  await renderScreen(<Welcome />);
  expect(screen.getAllByRole('image', { name: 'Aspirole logo' })).toHaveLength(1);
  const logo = screen.getByRole('image', { name: 'Aspirole logo' });
  expect(logo).toHaveStyle({ width: 168, height: 168 / LOGO_ASPECT });
  // On the gradient itself, with no tile: white wings and the orange badge.
  expect(logo.queryAll((i) => i.type === 'RNSVGRect')).toHaveLength(0);
  const { feathers, badge } = wings();
  expect(feathers).toHaveLength(8);
  feathers.forEach((f) => expect(f.props.stroke?.payload).toBe(processColor('#FFFFFF')));
  expect(badge.props.fill?.payload).toBe(processColor('#FF7A45'));
  expect(screen.getByRole('header', { name: 'Land your dream job, faster.' })).toBeOnTheScreen();
  expect(screen.getByRole('button', { name: 'Continue with Google' })).toBeOnTheScreen();
});

it('plays the logo’s story from nothing, the badge first', async () => {
  await renderScreen(<Welcome />);
  const { feathers, badge } = wings();
  expect(badge.props.r).toBe(0);
  feathers.forEach((f) => expect(f.props.strokeOpacity).toBe(0));
});

it('with Reduce Motion on, shows the finished logo straight away', async () => {
  mockReduceMotion = true;
  await renderScreen(<Welcome />);
  const { feathers, badge } = wings();
  expect(badge.props.r).toBeCloseTo(LOGO_BADGE.r, 6);
  feathers.forEach((f) => {
    expect(f.props.strokeOpacity).toBe(1);
    expect(f.props.strokeDashoffset ?? 0).toBe(0);
  });
});
