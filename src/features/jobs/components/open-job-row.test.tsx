import { render, screen, userEvent } from '@testing-library/react-native';
import type { ComponentProps } from 'react';
import { openJob } from '../testing/fixtures';
import { OpenJobRow } from './open-job-row';

type Props = ComponentProps<typeof OpenJobRow>;

const TWO_DAYS_AGO = new Date(Date.now() - 2 * 24 * 60 * 60 * 1000).toISOString();
const job = openJob('j1', {
  company_name: 'Kiran Retail',
  location: 'Pune',
  salary_min: 400000,
  salary_max: 600000,
  salary_currency: 'INR',
  salary_period: 'year',
  created_at: TWO_DAYS_AGO,
});

// Text as a person reads it: the no-break spaces and word joiners that keep a fact on one line are invisible.
const asRead = { normalizer: (s: string) => s.replace(/\u2060/g, '').replace(/\s+/g, ' ').trim() };

async function show(overrides: Partial<Props> = {}) {
  const handlers = { onPress: jest.fn(), onCheck: jest.fn(), onApply: jest.fn() };
  await render(<OpenJobRow job={job} fit={null} listed={null} index={0} checking={false} {...handlers} {...overrides} />);
  return handlers;
}

describe('OpenJobRow', () => {
  it('shows the job, the company, where, the pay and when it was posted', async () => {
    await show();
    expect(screen.getByText('Data Analyst')).toBeOnTheScreen();
    expect(screen.getByText('Kiran Retail')).toBeOnTheScreen();
    expect(screen.getByText('Pune · On-site · ₹4–6 LPA', asRead)).toBeOnTheScreen();
    expect(screen.getByText('2 days ago')).toBeOnTheScreen();
    expect(screen.getByRole('button', { name: 'Data Analyst, Kiran Retail · Pune.' })).toBeOnTheScreen();
  });

  it('keeps a short fact such as the pay on one line, and lets a long one wrap', async () => {
    await show({ job: { ...job, location: 'Plot 14, Rajiv Gandhi Infotech Park, Hinjewadi Phase 2, Pune' } });
    const facts = String(screen.getByText(/Hinjewadi/).props.children);
    // "₹4–6 LPA" never breaks: no ordinary space in it, and none after the dash.
    expect(facts).toMatch(/₹4–\u20606\u00A0LPA$/);
    // A long address may: its spaces stay ordinary.
    expect(facts).toContain('Rajiv Gandhi Infotech Park');
  });

  it('shows why it is suggested as a ticked list, and says it to screen readers', async () => {
    await show({ why: ['Matches your goal', 'You have SQL, Excel and 1 more', 'Fits your 1 year'] });
    expect(screen.getByTestId('open-job-why-j1')).toBeOnTheScreen();
    for (const reason of ['Matches your goal', 'You have SQL, Excel and 1 more', 'Fits your 1 year']) expect(screen.getByText(reason)).toBeOnTheScreen();
    expect(
      screen.getByRole('button', {
        name: 'Data Analyst, Kiran Retail · Pune. Suggested because: Matches your goal, You have SQL, Excel and 1 more, Fits your 1 year.',
      }),
    ).toBeOnTheScreen();
  });

  it('marks a job found on the company’s own careers site as found by Aspirole', async () => {
    await show({ job: { ...job, found_by_naukriswitch: true } });
    expect(screen.getByText('Found by Aspirole')).toBeOnTheScreen();
    expect(screen.getByText('Kiran Retail')).toBeOnTheScreen();
    expect(screen.queryByText(/naukri ?switch/i)).toBeNull();
  });

  it('a job the company posted itself has no "Found by" mark', async () => {
    await show();
    expect(screen.queryByText(/Found by/)).toBeNull();
  });

  it('has no why on Open jobs, nor when there is no reason to give', async () => {
    await show();
    expect(screen.queryByTestId('open-job-why-j1')).toBeNull();
    await show({ why: [] });
    expect(screen.queryByTestId('open-job-why-j1')).toBeNull();
    expect(screen.getByRole('button', { name: 'Data Analyst, Kiran Retail · Pune.' })).toBeOnTheScreen();
  });

  it('opens the job, checks the Job Fit or applies, each from its own button', async () => {
    const user = userEvent.setup();
    const { onPress, onCheck, onApply } = await show({ why: ['Matches your goal'] });
    await user.press(screen.getByTestId('open-job-j1'));
    await user.press(screen.getByRole('button', { name: 'Check your Job Fit for Data Analyst' }));
    await user.press(screen.getByRole('link', { name: 'Apply for Data Analyst on the company’s site' }));
    expect(onPress).toHaveBeenCalledTimes(1);
    expect(onCheck).toHaveBeenCalledTimes(1);
    expect(onApply).toHaveBeenCalledTimes(1);
  });

  it('can’t be checked twice while a check is running', async () => {
    const user = userEvent.setup();
    const { onCheck } = await show({ checking: true });
    const button = screen.getByRole('button', { name: 'Check your Job Fit for Data Analyst' });
    expect(button).toBeBusy();
    expect(button).toBeDisabled();
    await user.press(button);
    expect(onCheck).not.toHaveBeenCalled();
  });

  it('shows the score once checked, in place of the check, and where it is on the person’s list', async () => {
    await show({ fit: 82, listed: 'saved' });
    expect(screen.queryByRole('button', { name: 'Check your Job Fit for Data Analyst' })).toBeNull();
    expect(screen.getByRole('button', { name: 'Data Analyst, Kiran Retail · Pune. 82 percent fit.' })).toBeOnTheScreen();
    expect(screen.getByText('Saved')).toBeOnTheScreen();
    expect(screen.getByRole('link', { name: 'Apply for Data Analyst on the company’s site' })).toBeOnTheScreen();
  });
});
