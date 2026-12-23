// Pure logic for employer email-OTP verification. No I/O here, so it runs the
// same in Deno (Edge Functions) and Node (unit tests).

export const OTP_LENGTH = 6;
export const OTP_TTL_MINUTES = 10;
export const MAX_ATTEMPTS = 5;
export const MAX_SENDS_PER_HOUR = 3;

const EMAIL_RE = /^[a-z0-9._%+-]{1,64}@([a-z0-9-]{1,63}\.)+[a-z]{2,24}$/;

export type DomainCheck =
  | { ok: true; email: string; domain: string }
  | { ok: false; reason: 'invalid_email' | 'free_or_disposable' | 'domain_mismatch' };

/** Lower-cases a website ("https://www.Zomato.com/careers") to its host ("zomato.com"). */
export function websiteToDomain(website: string): string | null {
  try {
    const url = new URL(/^https?:\/\//i.test(website) ? website : `https://${website}`);
    return url.hostname.toLowerCase().replace(/^www\./, '') || null;
  } catch {
    return null;
  }
}

/**
 * The work email must be valid, not from a free/disposable provider, and on the
 * company's website domain (or a subdomain of it, e.g. hr@in.company.com).
 */
export function checkWorkEmail(rawEmail: string, website: string, blocked: Iterable<string>): DomainCheck {
  const email = rawEmail.trim().toLowerCase();
  if (!EMAIL_RE.test(email)) return { ok: false, reason: 'invalid_email' };
  const domain = email.split('@')[1];
  const blockedSet = new Set([...blocked].map((d) => d.toLowerCase()));
  if (blockedSet.has(domain)) return { ok: false, reason: 'free_or_disposable' };
  const site = websiteToDomain(website);
  if (!site || !(domain === site || domain.endsWith(`.${site}`))) {
    return { ok: false, reason: 'domain_mismatch' };
  }
  return { ok: true, email, domain: site };
}

/** Uniformly random 6-digit code (rejection sampling, so no modulo bias). */
export function generateOtp(): string {
  const limit = 4_294_967_296 - (4_294_967_296 % 1_000_000);
  const buf = new Uint32Array(1);
  do {
    crypto.getRandomValues(buf);
  } while (buf[0] >= limit);
  return String(buf[0] % 1_000_000).padStart(OTP_LENGTH, '0');
}

/**
 * HMAC-SHA256 of the code, bound to the challenge id, keyed with a server-only
 * secret. A leaked database row alone can't be brute-forced offline.
 */
export async function hashOtp(code: string, challengeId: string, secret: string): Promise<string> {
  const enc = new TextEncoder();
  const key = await crypto.subtle.importKey('raw', enc.encode(secret), { name: 'HMAC', hash: 'SHA-256' }, false, ['sign']);
  const sig = await crypto.subtle.sign('HMAC', key, enc.encode(`${challengeId}:${code}`));
  return Array.from(new Uint8Array(sig), (b) => b.toString(16).padStart(2, '0')).join('');
}

/** Constant-time string comparison, so timing can't reveal how many characters matched. */
export function timingSafeEqual(a: string, b: string): boolean {
  if (a.length !== b.length) return false;
  let diff = 0;
  for (let i = 0; i < a.length; i++) diff |= a.charCodeAt(i) ^ b.charCodeAt(i);
  return diff === 0;
}

export type Challenge = { attempts: number; expires_at: string; consumed_at: string | null };

export type VerifyOutcome = 'ok' | 'expired' | 'too_many_attempts' | 'already_used' | 'wrong_code';

export function challengeState(c: Challenge, now = new Date()): Exclude<VerifyOutcome, 'ok' | 'wrong_code'> | 'open' {
  if (c.consumed_at) return 'already_used';
  if (new Date(c.expires_at) <= now) return 'expired';
  if (c.attempts >= MAX_ATTEMPTS) return 'too_many_attempts';
  return 'open';
}

/**
 * Checks a guess, counting it first. `claimAttempt` moves the counter from the value we read to the
 * next, and says whether it did: when another guess got there first, this one is not checked at all.
 * Otherwise guesses sent at the same moment would share one count and pass the limit.
 */
export async function checkCode(
  code: string,
  challenge: { id: string; attempts: number; code_hash: string },
  secret: string,
  claimAttempt: (id: string, attempts: number) => Promise<boolean>,
): Promise<'ok' | 'wrong_code' | 'try_again'> {
  if (!(await claimAttempt(challenge.id, challenge.attempts))) return 'try_again';
  return timingSafeEqual(await hashOtp(code, challenge.id, secret), challenge.code_hash) ? 'ok' : 'wrong_code';
}
