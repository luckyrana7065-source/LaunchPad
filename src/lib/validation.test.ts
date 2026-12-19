import { changeLanguage } from 'i18next';
import { COUNTRIES, emailSchema, firstError, nameSchema, otpSchema, passwordSchema, toE164 } from './validation';

const IN = COUNTRIES.find((c) => c.iso === 'IN')!;
const US = COUNTRIES.find((c) => c.iso === 'US')!;

describe('toE164', () => {
  it('formats Indian numbers with spaces, dashes, leading 0 or country code', () => {
    expect(toE164(IN, '98765 43210')).toEqual({ ok: true, value: '+919876543210' });
    expect(toE164(IN, '098765-43210')).toEqual({ ok: true, value: '+919876543210' });
    expect(toE164(IN, '919876543210')).toEqual({ ok: true, value: '+919876543210' });
  });
  it('rejects wrong lengths and invalid Indian prefixes', () => {
    expect(toE164(IN, '12345').ok).toBe(false);
    expect(toE164(IN, '5876543210').ok).toBe(false);
  });
  it('handles other countries', () => {
    expect(toE164(US, '(415) 555-0123')).toEqual({ ok: true, value: '+14155550123' });
  });
});

describe('schemas', () => {
  it('normalizes and validates email', () => {
    expect(emailSchema.parse('  Asha@Example.COM ')).toBe('asha@example.com');
    expect(firstError(emailSchema, 'not-an-email')).toBe('Enter a valid email address');
  });
  it('enforces password rules', () => {
    expect(firstError(passwordSchema, 'short1')).toMatch(/8 characters/);
    expect(firstError(passwordSchema, 'onlyletters')).toMatch(/number/);
    expect(firstError(passwordSchema, '12345678')).toMatch(/letter/);
    expect(firstError(passwordSchema, 'launch2026')).toBeNull();
  });
  it('accepts international names and rejects markup', () => {
    expect(firstError(nameSchema, 'Aarav Sharma')).toBeNull();
    expect(firstError(nameSchema, 'José O’Neil-Núñez'.replace('’', "'"))).toBeNull();
    expect(firstError(nameSchema, '<script>')).not.toBeNull();
  });
  it('translates messages when checked, in the current language', async () => {
    await changeLanguage('hi-Latn');
    try {
      expect(firstError(emailSchema, 'not-an-email')).toBe('Sahi email address daalein');
      expect(toE164(IN, '12345')).toEqual({ ok: false, error: 'Sahi 10-digit India mobile number daalein' });
    } finally {
      await changeLanguage('en');
    }
    expect(firstError(emailSchema, 'not-an-email')).toBe('Enter a valid email address');
  });
  it('requires exactly 6 OTP digits', () => {
    expect(otpSchema.safeParse('123456').success).toBe(true);
    expect(otpSchema.safeParse('12345').success).toBe(false);
  });
});
