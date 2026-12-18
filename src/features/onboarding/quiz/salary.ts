/**
 * Expected-salary range chips (yearly CTC in INR, "LPA" = lakh per annum).
 * We store one representative number per range so the value fits the
 * expected_salary column and can be compared with role salary bands.
 */
export type SalaryChip = { id: string; label: string; min: number; max: number | null; value: number };

const LAKH = 100_000;

export const SALARY_CHIPS: readonly SalaryChip[] = [
  { id: 'lt3', label: 'Under ₹3 LPA', min: 0, max: 3 * LAKH, value: 2.5 * LAKH },
  { id: '3to5', label: '₹3–5 LPA', min: 3 * LAKH, max: 5 * LAKH, value: 4 * LAKH },
  { id: '5to8', label: '₹5–8 LPA', min: 5 * LAKH, max: 8 * LAKH, value: 6.5 * LAKH },
  { id: '8to12', label: '₹8–12 LPA', min: 8 * LAKH, max: 12 * LAKH, value: 10 * LAKH },
  { id: '12to20', label: '₹12–20 LPA', min: 12 * LAKH, max: 20 * LAKH, value: 16 * LAKH },
  { id: '20plus', label: '₹20 LPA+', min: 20 * LAKH, max: null, value: 25 * LAKH },
];

/** Yearly amount stored for a chip. */
export function salaryForChip(id: string): number | null {
  return SALARY_CHIPS.find((c) => c.id === id)?.value ?? null;
}

/** Which chip a stored amount falls in (min inclusive, max exclusive), or null. */
export function chipForSalary(amount: number | null): string | null {
  if (amount === null || !Number.isFinite(amount) || amount < 0) return null;
  return SALARY_CHIPS.find((c) => amount >= c.min && (c.max === null || amount < c.max))?.id ?? null;
}
