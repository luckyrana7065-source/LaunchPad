import { runQuery } from '@/lib/query';
import { supabase } from '@/lib/supabase';
import { COUNTRIES, DEFAULT_COUNTRY, type Country } from '@/lib/validation';

/**
 * Saves the signed-in person's mobile number (E.164), or none: null on Skip or to remove it. Either
 * way they have been asked, so the app doesn't ask again. No SMS code checks the number.
 */
export async function saveMyMobile(mobile: string | null): Promise<void> {
  await runQuery(() => supabase.rpc('save_my_mobile', { p_mobile: mobile }));
}

/** A saved number back into the country and the digits typed: "+919876543210" is India, "9876543210". */
export function splitMobile(mobile: string | null | undefined): { country: Country; number: string } {
  const digits = (mobile ?? '').replace(/\D/g, '');
  const country = [...COUNTRIES]
    .sort((a, b) => b.dial.length - a.dial.length)
    .find((c) => digits.startsWith(c.dial) && digits.length - c.dial.length >= c.digits[0] && digits.length - c.dial.length <= c.digits[1]);
  return country ? { country, number: digits.slice(country.dial.length) } : { country: DEFAULT_COUNTRY, number: '' };
}
