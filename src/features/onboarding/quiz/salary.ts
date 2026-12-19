/**
 * Expected-salary range chips (yearly CTC in INR, "LPA" = lakh per annum).
 * We store one representative number per range so the value fits the
 * expected_salary column and can be compared with role salary bands.
 * Chip labels are translated at render time: onboarding:salary.chips.<id>.
 */
export type SalaryChipId = 'lt3' | '3to5' | '5to8' | '8to12' | '12to20' | '20plus';
export type SalaryChip = { id: SalaryChipId; min: number; max: number | null; value: number };

const LAKH = 100_000;

export const SALARY_CHIPS: readonly SalaryChip[] = [
  { id: 'lt3', min: 0, max: 3 * LAKH, value: 2.5 * LAKH },
  { id: '3to5', min: 3 * LAKH, max: 5 * LAKH, value: 4 * LAKH },
  { id: '5to8', min: 5 * LAKH, max: 8 * LAKH, value: 6.5 * LAKH },
  { id: '8to12', min: 8 * LAKH, max: 12 * LAKH, value: 10 * LAKH },
  { id: '12to20', min: 12 * LAKH, max: 20 * LAKH, value: 16 * LAKH },
  { id: '20plus', min: 20 * LAKH, max: null, value: 25 * LAKH },
];

/** Yearly amount stored for a chip. */
export function salaryForChip(id: string): number | null {
  return SALARY_CHIPS.find((c) => c.id === id)?.value ?? null;
}

/** Which chip a stored amount falls in (min inclusive, max exclusive), or null. */
export function chipForSalary(amount: number | null): SalaryChipId | null {
  if (amount === null || !Number.isFinite(amount) || amount < 0) return null;
  return SALARY_CHIPS.find((c) => amount >= c.min && (c.max === null || amount < c.max))?.id ?? null;
}
