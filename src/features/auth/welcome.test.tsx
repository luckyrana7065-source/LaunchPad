// The welcome screen as a person first meets it: the logo at the top, named once for screen
// readers, then the headline and the ways to sign in. The logo is the app's own, drawn from the
// shared shapes; only the router, Supabase and the sign-in providers are stand-ins.
import { screen } from '@testing-library/react-native';
import { LOGO_BADGE, LOGO_FEATHERS } from '@/components/ui/logo-motion';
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
  expect(screen.getByRole('image', { name: 'Aspirole logo' })).toHaveStyle({ width: 96, height: 96 });
  expect(wings().feathers).toHaveLength(8);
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
