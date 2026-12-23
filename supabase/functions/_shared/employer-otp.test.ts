import { challengeState, checkCode, checkWorkEmail, generateOtp, hashOtp, timingSafeEqual, websiteToDomain } from './employer-otp';

const blocked = ['gmail.com', 'mailinator.com'];

describe('checkWorkEmail', () => {
  it('accepts a company email on the website domain or a subdomain', () => {
    expect(checkWorkEmail('HR@Zomato.com', 'https://www.zomato.com/careers', blocked)).toEqual({ ok: true, email: 'hr@zomato.com', domain: 'zomato.com' });
    expect(checkWorkEmail('hr@in.acme.co', 'acme.co', blocked).ok).toBe(true);
  });
  it('rejects free and disposable providers', () => {
    expect(checkWorkEmail('boss@gmail.com', 'gmail.com', blocked)).toEqual({ ok: false, reason: 'free_or_disposable' });
  });
  it('rejects mismatched or look-alike domains', () => {
    expect(checkWorkEmail('hr@zomato-careers.com', 'zomato.com', blocked)).toEqual({ ok: false, reason: 'domain_mismatch' });
    expect(checkWorkEmail('hr@evilzomato.com', 'zomato.com', blocked)).toEqual({ ok: false, reason: 'domain_mismatch' });
  });
  it('rejects invalid emails', () => {
    expect(checkWorkEmail('not an email', 'x.com', blocked)).toEqual({ ok: false, reason: 'invalid_email' });
  });
  it('parses websites', () => expect(websiteToDomain('WWW.Example.com/jobs')).toBe('example.com'));
});

describe('OTP crypto', () => {
  it('generates 6-digit codes', () => {
    for (let i = 0; i < 200; i++) expect(generateOtp()).toMatch(/^\d{6}$/);
  });
  it('hashes deterministically per challenge and secret', async () => {
    const a = await hashOtp('123456', 'c1', 'secret');
    expect(a).toHaveLength(64);
    expect(await hashOtp('123456', 'c1', 'secret')).toBe(a);
    expect(await hashOtp('123456', 'c2', 'secret')).not.toBe(a);
    expect(await hashOtp('123456', 'c1', 'other')).not.toBe(a);
  });
  it('compares in constant time', () => {
    expect(timingSafeEqual('abc', 'abc')).toBe(true);
    expect(timingSafeEqual('abc', 'abd')).toBe(false);
    expect(timingSafeEqual('abc', 'ab')).toBe(false);
  });
  it('reports challenge state', () => {
    const future = new Date(Date.now() + 60_000).toISOString();
    expect(challengeState({ attempts: 0, expires_at: future, consumed_at: null })).toBe('open');
    expect(challengeState({ attempts: 5, expires_at: future, consumed_at: null })).toBe('too_many_attempts');
    expect(challengeState({ attempts: 0, expires_at: new Date(0).toISOString(), consumed_at: null })).toBe('expired');
    expect(challengeState({ attempts: 0, expires_at: future, consumed_at: future })).toBe('already_used');
  });
});

describe('checkCode', () => {
  /** A row whose counter only moves when it still has the value the caller read, like the SQL update. */
  const row = () => {
    let attempts = 0;
    const claim = async (_id: string, read: number) => {
      if (attempts !== read) return false;
      attempts += 1;
      return true;
    };
    return { claim, attempts: () => attempts };
  };

  it('accepts the right code and refuses a wrong one, counting both', async () => {
    const r = row();
    const code_hash = await hashOtp('123456', 'c1', 'secret');
    expect(await checkCode('000000', { id: 'c1', attempts: 0, code_hash }, 'secret', r.claim)).toBe('wrong_code');
    expect(await checkCode('123456', { id: 'c1', attempts: 1, code_hash }, 'secret', r.claim)).toBe('ok');
    expect(r.attempts()).toBe(2);
  });

  it('guesses sent at the same moment: only one is checked, even if another is right', async () => {
    const r = row();
    const code_hash = await hashOtp('123456', 'c1', 'secret');
    const guesses = ['000000', '111111', '123456', '222222'];
    const results = await Promise.all(guesses.map((g) => checkCode(g, { id: 'c1', attempts: 0, code_hash }, 'secret', r.claim)));
    expect(results).toEqual(['wrong_code', 'try_again', 'try_again', 'try_again']);
    expect(r.attempts()).toBe(1);
  });
});
