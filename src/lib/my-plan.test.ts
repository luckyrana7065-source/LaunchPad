import { formatPlanDate, toMyPlan } from './my-plan';

it('reads the plan row, and treats anything odd as the free plan', () => {
  expect(toMyPlan([{ plan_id: 'pro_monthly', pro: true, pro_until: '2027-01-25T10:00:00Z' }])).toEqual({ pro: true, proUntil: '2027-01-25T10:00:00Z' });
  expect(toMyPlan([{ plan_id: 'free', pro: false, pro_until: null }])).toEqual({ pro: false, proUntil: null });
  expect(toMyPlan(null)).toEqual({ pro: false, proUntil: null });
  expect(toMyPlan([{ pro: 'yes' }])).toEqual({ pro: false, proUntil: null });
});

it('shows the end date in India', () => {
  expect(formatPlanDate('2027-01-24T20:00:00Z')).toMatch(/25 Jan 2027/);
});
