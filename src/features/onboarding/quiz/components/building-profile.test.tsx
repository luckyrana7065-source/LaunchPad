// The "building your career profile" wait, as the person sees it after the last quiz answer: the
// logo spreading its wings on a loop, straight on the page with no tile, their name, and what is
// happening. The logo is decoration here, hidden from screen readers: they hear the words.
import { screen } from '@testing-library/react-native';
import { processColor } from 'react-native';
import { LOGO_FEATHERS } from '@/components/ui/logo-motion';
import { renderScreen } from '@/lib/testing/render-screen';
import { BuildingProfile } from './building-profile';

jest.mock('react-native-reanimated', () => jest.requireActual('@/lib/testing/drawn-reanimated').drawnReanimated());

it('shows the logo with its wings, the person’s name and what is happening', async () => {
  await renderScreen(<BuildingProfile name="Asha Verma" />);
  expect(screen.getByRole('header', { name: 'Nice work, Asha!' })).toBeOnTheScreen();
  expect(screen.getByText('Reading your interests…')).toBeOnTheScreen();
  // Hidden from screen readers, but drawn: the same eight feathers as everywhere else.
  expect(screen.queryByRole('image', { name: 'Aspirole logo' })).toBeNull();
  const logo = screen.getByTestId('logo', { includeHiddenElements: true });
  const feathers = logo.queryAll((i) => i.type === 'RNSVGPath' && LOGO_FEATHERS.some((f) => f.d === i.props.d));
  expect(feathers).toHaveLength(8);
  // On the light page: indigo wings and the deep orange badge, with no tile round them.
  feathers.forEach((f) => expect(f.props.stroke?.payload).toBe(processColor('#4338CA')));
  const [badge] = logo.queryAll((i) => i.type === 'RNSVGCircle');
  expect(badge.props.fill?.payload).toBe(processColor('#EA580C'));
  expect(logo.queryAll((i) => i.type === 'RNSVGRect')).toHaveLength(0);
});
