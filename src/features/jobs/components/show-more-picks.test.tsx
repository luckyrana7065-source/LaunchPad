import { render, screen, userEvent } from '@testing-library/react-native';
import { ShowMorePicks } from './show-more-picks';

const props = { shown: 20, found: 45, moreToRead: true, page: 20, loading: false, error: null, nothingNewIn: null, onShowMore: jest.fn() };
const showMore = () => screen.getByRole('button', { name: 'Show more' });

beforeEach(() => props.onShowMore.mockReset());

describe('ShowMorePicks', () => {
  it('says how many picks are shown of how many were found, and shows more on a tap', async () => {
    const user = userEvent.setup();
    await render(<ShowMorePicks {...props} />);
    expect(screen.getByText('Showing 20 of 45')).toBeOnTheScreen();
    expect(screen.getByHintText('Shows up to 20 more jobs that suit you')).toBe(showMore());
    await user.press(showMore());
    expect(props.onShowMore).toHaveBeenCalledTimes(1);
  });

  it('with nothing older to look through, the hint says how many are left', async () => {
    const { rerender } = await render(<ShowMorePicks {...props} shown={40} moreToRead={false} />);
    expect(screen.getByHintText('Shows up to 5 more jobs that suit you')).toBe(showMore());
    await rerender(<ShowMorePicks {...props} shown={44} moreToRead={false} />);
    expect(screen.getByHintText('Shows 1 more job that suits you')).toBe(showMore());
  });

  it('every pick found is shown, and older jobs are left: says so', async () => {
    await render(<ShowMorePicks {...props} shown={1200} found={1200} />);
    expect(screen.getByText('Showing all 1,200 found so far')).toBeOnTheScreen();
    expect(showMore()).toBeOnTheScreen();
  });

  it('with no picks yet, offers to look through older jobs', async () => {
    const user = userEvent.setup();
    await render(<ShowMorePicks {...props} shown={0} found={0} />);
    expect(screen.queryByText(/^Showing/)).toBeNull();
    const look = screen.getByRole('button', { name: 'Look through older jobs' });
    expect(screen.getByHintText('Looks for jobs that suit you among older open jobs')).toBe(look);
    await user.press(look);
    expect(props.onShowMore).toHaveBeenCalledTimes(1);
  });

  it('says when the last look found nothing new', async () => {
    await render(<ShowMorePicks {...props} shown={20} found={20} nothingNewIn={150} />);
    expect(screen.getByText('Nothing new for you in the next 150 jobs. Tap again to look at older ones.')).toBeOnTheScreen();
  });

  it('when looking failed, says why (not "nothing new") and keeps the button', async () => {
    const user = userEvent.setup();
    await render(<ShowMorePicks {...props} nothingNewIn={50} error="Check your connection and try again." />);
    expect(screen.getByText('We couldn’t look for more jobs. Check your connection and try again.')).toBeOnTheScreen();
    expect(screen.queryByText(/Nothing new for you/)).toBeNull();
    await user.press(showMore());
    expect(props.onShowMore).toHaveBeenCalledTimes(1);
  });

  it('while looking, the button is busy and can’t be tapped again', async () => {
    const user = userEvent.setup();
    await render(<ShowMorePicks {...props} loading />);
    expect(showMore()).toBeBusy();
    expect(showMore()).toBeDisabled();
    await user.press(showMore());
    expect(props.onShowMore).not.toHaveBeenCalled();
  });
});
