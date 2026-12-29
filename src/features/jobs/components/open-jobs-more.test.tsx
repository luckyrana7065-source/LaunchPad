import { render, screen, userEvent } from '@testing-library/react-native';
import { OpenJobsMore } from './open-jobs-more';

const props = { shown: 50, total: 1234, page: 50, canLoadMore: true, loading: false, error: null, onLoadMore: jest.fn() };
const loadMore = () => screen.getByRole('button', { name: 'Load more' });

beforeEach(() => props.onLoadMore.mockReset());

describe('OpenJobsMore', () => {
  it('says how many are shown of how many are live, and loads more on a tap', async () => {
    const user = userEvent.setup();
    await render(<OpenJobsMore {...props} />);
    expect(screen.getByText('Showing 50 of 1,234')).toBeOnTheScreen();
    expect(screen.getByHintText('Shows the next 50 jobs')).toBe(loadMore());
    await user.press(loadMore());
    expect(props.onLoadMore).toHaveBeenCalledTimes(1);
  });

  it('near the end, the hint says how many are left', async () => {
    const { rerender } = await render(<OpenJobsMore {...props} shown={1230} />);
    expect(screen.getByHintText('Shows the next 4 jobs')).toBe(loadMore());
    await rerender(<OpenJobsMore {...props} shown={1233} />);
    expect(screen.getByHintText('Shows the next job')).toBe(loadMore());
    // A count behind what's left to read (it is minutes old) never says "the next 0".
    await rerender(<OpenJobsMore {...props} shown={1234} />);
    expect(screen.getByHintText('Shows the next job')).toBe(loadMore());
  });

  it('while loading, the button is busy and can’t be tapped again', async () => {
    const user = userEvent.setup();
    await render(<OpenJobsMore {...props} loading />);
    expect(loadMore()).toBeBusy();
    expect(loadMore()).toBeDisabled();
    await user.press(loadMore());
    expect(props.onLoadMore).not.toHaveBeenCalled();
  });

  it('when loading failed, says why and keeps the button to try again', async () => {
    const user = userEvent.setup();
    await render(<OpenJobsMore {...props} error="Check your connection and try again." />);
    expect(screen.getByText('We couldn’t load more jobs. Check your connection and try again.')).toBeOnTheScreen();
    await user.press(loadMore());
    expect(props.onLoadMore).toHaveBeenCalledTimes(1);
  });

  it('at the end, says that’s all of them, with no button', async () => {
    const { rerender } = await render(<OpenJobsMore {...props} shown={1234} canLoadMore={false} />);
    expect(screen.getByText('That’s all 1,234 live jobs')).toBeOnTheScreen();
    expect(screen.queryByRole('button', { name: 'Load more' })).toBeNull();
    expect(screen.queryByText(/Showing/)).toBeNull();
    await rerender(<OpenJobsMore {...props} shown={1} total={1} canLoadMore={false} />);
    expect(screen.getByText('That’s the only live job')).toBeOnTheScreen();
  });
});
