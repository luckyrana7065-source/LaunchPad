/**
 * Pro plan facts the app states in its copy (DECISIONS: ₹499 a month or ₹2,499 for 6 months).
 * Pro can't be bought yet, so screens say "coming soon" and never link to a paywall.
 */
export const PRO_PRICE_INR = { monthly: 499, sixMonths: 2499 } as const;
export const PRO_AVAILABLE = false;

/** Rupees with Indian digit grouping: 1999 → "₹1,999", 150000 → "₹1,50,000". */
export function formatInr(amount: number): string {
  const n = Math.round(Math.abs(amount));
  const digits = String(n);
  const last3 = digits.slice(-3);
  const rest = digits.slice(0, -3).replace(/\B(?=(\d{2})+(?!\d))/g, ',');
  return `${amount < 0 ? '-' : ''}₹${rest ? `${rest},${last3}` : last3}`;
}

/** Interpolation values for copy that mentions the Pro price. */
export function proPriceParams(): { monthly: string; sixMonths: string } {
  return { monthly: formatInr(PRO_PRICE_INR.monthly), sixMonths: formatInr(PRO_PRICE_INR.sixMonths) };
}
