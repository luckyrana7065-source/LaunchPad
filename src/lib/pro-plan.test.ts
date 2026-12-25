import { formatInr, PRO_PRICE_INR, PRO_SOLD_IN_APP, proPriceParams } from './pro-plan';

describe('formatInr', () => {
  it.each([
    [0, '₹0'],
    [199, '₹199'],
    [1999, '₹1,999'],
    [19999, '₹19,999'],
    [150000, '₹1,50,000'],
    [12345678, '₹1,23,45,678'],
    [-1999, '-₹1,999'],
    [199.4, '₹199'],
  ])('%p → %p', (n, out) => expect(formatInr(n)).toBe(out));
});

it('states the Pro price from DECISIONS and that Pro is not for sale yet', () => {
  expect(PRO_PRICE_INR).toEqual({ monthly: 499, sixMonths: 2499 });
  expect(proPriceParams()).toEqual({ monthly: '₹499', sixMonths: '₹2,499' });
  expect(PRO_SOLD_IN_APP).toBe(false);
});
