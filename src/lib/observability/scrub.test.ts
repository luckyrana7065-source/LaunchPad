import { scrubBreadcrumb, scrubEvent, scrubText, scrubUrl } from './scrub';

describe('crash report scrubbing', () => {
  it('hides emails, phone numbers and tokens', () => {
    expect(scrubText('Failed for asha.verma@example.com')).toBe('Failed for [email]');
    expect(scrubText('OTP to +91 98765 43210 failed')).toBe('OTP to [number] failed');
    expect(scrubText('call 9876543210')).toBe('call [number]');
    expect(scrubText('auth Bearer eyJhbGciOi.eyJzdWIiOi.c2lnbmF0dXJl')).toBe('auth [token]');
  });

  it('keeps ordinary numbers like status codes and years', () => {
    expect(scrubText('HTTP 503 in 2026 after 1200 ms')).toBe('HTTP 503 in 2026 after 1200 ms');
  });

  it('drops query strings from URLs', () => {
    expect(scrubUrl('https://x.supabase.co/rest/v1/resumes?id=eq.123&select=*')).toBe('https://x.supabase.co/rest/v1/resumes');
  });

  it('never sends console breadcrumbs, and trims network ones', () => {
    expect(scrubBreadcrumb({ category: 'console', message: 'résumé text' })).toBeNull();
    const net = scrubBreadcrumb({
      category: 'fetch',
      data: { method: 'POST', status_code: 500, url: 'https://a.co/f?x=1', request_body: 'secret', response_body: 'more' },
    });
    expect(net?.data).toEqual({ method: 'POST', status_code: 500, url: 'https://a.co/f' });
  });

  it('removes the user, extras, request body and device name', () => {
    const out = scrubEvent({
      user: { id: 'u1', email: 'a@b.co' },
      extra: { resume: 'text' },
      server_name: 'Asha’s iPhone',
      request: { url: 'https://a.co/p?t=1', data: 'body' } as { url?: string },
      message: 'Failed for a@b.co',
      exception: { values: [{ type: 'Error', value: 'bad phone 9876543210' }] },
      contexts: { device: { name: 'Asha’s iPhone', model: 'Pixel' }, os: { name: 'Android' }, state: { form: 'x' } },
    });
    expect(out.user).toBeUndefined();
    expect(out.extra).toBeUndefined();
    expect(out.server_name).toBeUndefined();
    expect(out.request).toEqual({ url: 'https://a.co/p' });
    expect(out.message).toBe('Failed for [email]');
    expect(out.exception?.values?.[0].value).toBe('bad phone [number]');
    expect(out.contexts).toEqual({ device: { name: undefined, model: 'Pixel' }, os: { name: 'Android' } });
  });
});
