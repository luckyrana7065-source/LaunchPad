import { z } from 'zod';
import { i18n } from '@/i18n';

export type Country = { iso: string; name: string; dial: string; flag: string; digits: [number, number] };

/** Supported countries for phone sign-in. digits = allowed national-number length. */
export const COUNTRIES: Country[] = [
  { iso: 'IN', name: 'India', dial: '91', flag: '🇮🇳', digits: [10, 10] },
  { iso: 'US', name: 'United States', dial: '1', flag: '🇺🇸', digits: [10, 10] },
  { iso: 'GB', name: 'United Kingdom', dial: '44', flag: '🇬🇧', digits: [10, 10] },
  { iso: 'AE', name: 'United Arab Emirates', dial: '971', flag: '🇦🇪', digits: [9, 9] },
  { iso: 'SG', name: 'Singapore', dial: '65', flag: '🇸🇬', digits: [8, 8] },
  { iso: 'CA', name: 'Canada', dial: '1', flag: '🇨🇦', digits: [10, 10] },
  { iso: 'AU', name: 'Australia', dial: '61', flag: '🇦🇺', digits: [9, 9] },
  { iso: 'NG', name: 'Nigeria', dial: '234', flag: '🇳🇬', digits: [10, 10] },
  { iso: 'PH', name: 'Philippines', dial: '63', flag: '🇵🇭', digits: [10, 10] },
  { iso: 'BD', name: 'Bangladesh', dial: '880', flag: '🇧🇩', digits: [10, 10] },
  { iso: 'NP', name: 'Nepal', dial: '977', flag: '🇳🇵', digits: [10, 10] },
];

export const DEFAULT_COUNTRY = COUNTRIES[0];

/** Turns a national number typed by the user into E.164 (+919876543210), or returns an error message. */
export function toE164(country: Country, raw: string): { ok: true; value: string } | { ok: false; error: string } {
  let digits = raw.replace(/\D/g, '');
  if (digits.startsWith('0')) digits = digits.replace(/^0+/, ''); // trunk prefix, e.g. 098...
  if (digits.startsWith(country.dial) && digits.length > country.digits[1]) digits = digits.slice(country.dial.length);
  const [min, max] = country.digits;
  if (digits.length < min || digits.length > max) {
    return { ok: false, error: i18n.t('errors:validation.phoneLength', { digits: min === max ? String(min) : `${min}–${max}`, country: country.name }) };
  }
  if (country.iso === 'IN' && !/^[6-9]/.test(digits)) {
    return { ok: false, error: i18n.t('errors:validation.phoneIndiaPrefix') };
  }
  return { ok: true, value: `+${country.dial}${digits}` };
}

// Messages are functions, so they are translated when a value is checked, in the current language.
export const emailSchema = z
  .string()
  .trim()
  .toLowerCase()
  .max(254, { error: () => i18n.t('errors:validation.emailTooLong') })
  .pipe(z.email({ error: () => i18n.t('errors:validation.emailInvalid') }));

/** 8–72 chars (bcrypt limit), at least one letter and one number. */
export const passwordSchema = z
  .string()
  .min(8, { error: () => i18n.t('errors:validation.passwordMin') })
  .max(72, { error: () => i18n.t('errors:validation.passwordMax') })
  .regex(/[A-Za-z]/, { error: () => i18n.t('errors:validation.passwordLetter') })
  .regex(/\d/, { error: () => i18n.t('errors:validation.passwordNumber') });

export const nameSchema = z
  .string()
  .trim()
  .min(1, { error: () => i18n.t('errors:validation.nameRequired') })
  .max(80, { error: () => i18n.t('errors:validation.nameTooLong') })
  .regex(/^[\p{L}\p{M} .'-]+$/u, { error: () => i18n.t('errors:validation.nameLetters') });

export const otpSchema = z.string().regex(/^\d{6}$/, { error: () => i18n.t('errors:validation.otpDigits') });

/** First error message from a zod parse, or null when valid. */
export function firstError<T>(schema: z.ZodType<T>, value: unknown): string | null {
  const r = schema.safeParse(value);
  return r.success ? null : (r.error.issues[0]?.message ?? i18n.t('errors:validation.invalid'));
}
