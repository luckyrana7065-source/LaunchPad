'use client';
import { type FormEvent, useState } from 'react';
import { errorCode, errorMessage } from '@/lib/errors';
import { supabase } from '@/lib/supabase';
import { Icon } from '../icon';
import { Notice, Spinner } from './ui';

/**
 * Sign in with an emailed code, for accounts that already exist (any email, no new accounts).
 * `path`: where the link in the email leads. `noAccount`: what to say when nobody has that email.
 */
export function CodeSignIn({ title, intro, path, noAccount }: { title: string; intro: string; path: string; noAccount?: string }) {
  const [step, setStep] = useState<'email' | 'code'>('email');
  const [email, setEmail] = useState('');
  const [code, setCode] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function send(e?: FormEvent) {
    e?.preventDefault();
    const address = email.trim().toLowerCase();
    setBusy(true);
    setError(null);
    const { error: err } = await supabase().auth.signInWithOtp({ email: address, options: { shouldCreateUser: false, emailRedirectTo: `${window.location.origin}${path}` } });
    setBusy(false);
    if (err) {
      const code = await errorCode(err);
      return setError(code === 'no_account' && noAccount ? noAccount : errorMessage(code));
    }
    setEmail(address);
    setStep('code');
  }

  async function verify(e: FormEvent) {
    e.preventDefault();
    setBusy(true);
    setError(null);
    const { error: err } = await supabase().auth.verifyOtp({ email, token: code.trim(), type: 'email' });
    setBusy(false);
    if (err) setError(errorMessage((await errorCode(err)) === 'code_expired' ? 'code_expired' : 'wrong_code'));
  }

  return (
    <div className="card mx-auto max-w-md p-7">
      {step === 'email' ? (
        <form onSubmit={send} className="space-y-4">
          <h2 className="font-display text-xl font-semibold">{title}</h2>
          <p className="text-sm text-muted">{intro}</p>
          <label className="block">
            <span className="text-sm font-semibold text-ink-soft">Email</span>
            <input type="email" required autoComplete="email" inputMode="email" value={email} onChange={(e) => setEmail(e.target.value)} placeholder="you@example.com" className="field mt-1.5" />
          </label>
          {error ? <Notice>{error}</Notice> : null}
          <button type="submit" className="btn-primary w-full" disabled={busy || !email.includes('@')}>
            {busy ? <Spinner /> : <Icon name="mail" className="size-4" />} Email me a sign-in code
          </button>
        </form>
      ) : (
        <form onSubmit={verify} className="space-y-4">
          <h2 className="font-display text-xl font-semibold">Check your email</h2>
          <p className="text-sm text-muted">
            We sent a code to <span className="font-semibold text-ink">{email}</span>. It can take a minute; check spam too.
          </p>
          <label className="block">
            <span className="text-sm font-semibold text-ink-soft">Code</span>
            <input
              required
              autoFocus
              inputMode="numeric"
              autoComplete="one-time-code"
              pattern="[0-9]{6,10}"
              maxLength={10}
              value={code}
              onChange={(e) => setCode(e.target.value.replace(/\D/g, ''))}
              placeholder="123456"
              className="field mt-1.5 text-center font-mono text-2xl tracking-[0.4em]"
            />
          </label>
          {error ? <Notice>{error}</Notice> : null}
          <button type="submit" className="btn-primary w-full" disabled={busy || code.length < 6}>
            {busy ? <Spinner /> : null} Sign in
          </button>
          <div className="flex justify-between text-sm">
            <button type="button" className="font-semibold text-brand-700 hover:underline" onClick={() => setStep('email')}>
              Use another email
            </button>
            <button type="button" className="font-semibold text-brand-700 hover:underline disabled:text-muted" disabled={busy} onClick={() => send()}>
              Send a new code
            </button>
          </div>
        </form>
      )}
    </div>
  );
}
