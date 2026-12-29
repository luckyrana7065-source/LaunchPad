import { render, screen, userEvent } from '@testing-library/react-native';
import { JobsTabs } from './jobs-tabs';

const counts = { open: 7, mine: 0 };

describe('JobsTabs', () => {
  it('offers For you, Open jobs and My jobs, with counts where known', async () => {
    await render(<JobsTabs value="suggested" onChange={jest.fn()} counts={counts} />);
    expect(screen.getAllByRole('tab').map((tab) => tab.props.accessibilityLabel)).toEqual(['For you', 'Open jobs · 7', 'My jobs · 0']);
  });

  it('groups the digits of a long count, as the rest of the app writes numbers', async () => {
    await render(<JobsTabs value="open" onChange={jest.fn()} counts={{ open: 123456, mine: 1200 }} />);
    expect(screen.getByRole('tab', { name: 'Open jobs · 1,23,456' })).toBeSelected();
    expect(screen.getByRole('tab', { name: 'My jobs · 1,200' })).toBeOnTheScreen();
  });

  it('marks the chosen tab as selected', async () => {
    await render(<JobsTabs value="open" onChange={jest.fn()} counts={counts} />);
    expect(screen.getByRole('tab', { name: 'Open jobs · 7' })).toBeSelected();
    expect(screen.getByRole('tab', { name: 'For you' })).not.toBeSelected();
  });

  it('changes tab on a tap, and does nothing on the tab already chosen', async () => {
    const user = userEvent.setup();
    const onChange = jest.fn();
    await render(<JobsTabs value="suggested" onChange={onChange} counts={counts} />);
    await user.press(screen.getByRole('tab', { name: 'For you' }));
    expect(onChange).not.toHaveBeenCalled();
    await user.press(screen.getByRole('tab', { name: 'My jobs · 0' }));
    expect(onChange).toHaveBeenCalledWith('mine');
  });
});
