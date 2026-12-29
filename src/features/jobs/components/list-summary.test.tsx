import { render, screen } from '@testing-library/react-native';
import { lightColors } from '@/theme/tokens';
import { ListSummary } from './list-summary';

const pill = () => screen.getByTestId('jobs-checks-left');

describe('ListSummary', () => {
  it('names the list as a heading, with the checks left in a blue pill', async () => {
    await render(<ListSummary title="4 jobs for you" checksLeft={2} />);
    expect(screen.getByRole('header', { name: '4 jobs for you' })).toBeOnTheScreen();
    expect(screen.getByText('2 Job Fit checks left')).toBeOnTheScreen();
    expect(pill()).toHaveAccessibleName('2 Job Fit checks left this month');
    expect(pill()).toHaveStyle({ backgroundColor: lightColors.primarySoft });
  });

  it('says one check, not one checks', async () => {
    await render(<ListSummary title="4 jobs for you" checksLeft={1} />);
    expect(screen.getByText('1 Job Fit check left')).toBeOnTheScreen();
  });

  it('turns the pill amber when no checks are left', async () => {
    await render(<ListSummary title="4 jobs for you" checksLeft={0} />);
    expect(screen.getByText('No Job Fit checks left')).toBeOnTheScreen();
    expect(pill()).toHaveStyle({ backgroundColor: lightColors.warningSoft });
  });

  it('shows no pill while the checks left are unknown', async () => {
    await render(<ListSummary title="100 open jobs · newest first" checksLeft={null} />);
    expect(screen.getByRole('header', { name: '100 open jobs · newest first' })).toBeOnTheScreen();
    expect(screen.queryByTestId('jobs-checks-left')).toBeNull();
  });

  it('adds the note under the title when there is one', async () => {
    await render(<ListSummary title="4 jobs for you" note="Not a Job Fit score." checksLeft={2} />);
    expect(screen.getByText('Not a Job Fit score.')).toBeOnTheScreen();
  });
});
