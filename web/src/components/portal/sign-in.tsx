'use client';
import Link from 'next/link';
import { type FormEvent, useState } from 'react';
import { errorCode, errorMessage } from '@/lib/errors';
import { supabase } from '@/lib/supabase';
import { Icon } from '../icon';
import { Notice, Spinner } from './ui';

/** Personal email providers: a company can't be verified with one, so say so before sending a code. */
const PERSONAL = /@(gmail|googlemail|yahoo|ymail|rocketmail|outlook|hotmail|icloud|aol|rediffmail)\.[a-z.]+$/i;

/** Sign in with a one-time code sent to a work email (a new account is made the first time). */
export function SignIn() {
  const [step, setStep] = useState<'email' | 'code'>('email');
  const [email, setEmail] = useState('');
  const [code, setCode] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function send(e?: FormEvent) {
    e?.preventDefault();
    const address = email.trim().toLowerCase();
    if (PERSONAL.test(address)) {
      setError(errorMessage('free_or_disposable'));
      return;
    }
    setBusy(true);
    setError(null);
    const { error: err } = await supabase().auth.signInWithOtp({
      email: address,
      options: { shouldCreateUser: true, emailRedirectTo: `${window.location.origin}/employer/` },
    });
    setBusy(false);
    if (err) {
      setError(errorMessage(await errorCode(err)));
      return;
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
    <div className="mx-auto grid max-w-5xl items-center gap-12 lg:grid-cols-2">
      <div>
        <p className="eyebrow">Employer portal</p>
        <h1 className="mt-3 text-3xl font-bold">Post your jobs on NaukriSwitch</h1>
        <p className="mt-4 text-lg text-muted">Sign in with your work email. Paste your job links, press Publish, and they’re live in the app and on our job board.</p>
        <ul className="mt-6 space-y-3 text-ink-soft">
          {['Free, with no limit on views or applicants', 'Applicants apply on your own careers page', 'Only verified companies can post'].map((t) => (
            <li key={t} className="flex gap-2">
              <Icon name="check" className="mt-0.5 size-5 shrink-0 text-good" /> {t}
            </li>
          ))}
        </ul>
      </div>
      <div className="card p-7">
        {step === 'email' ? (
          <form onSubmit={send} className="space-y-4">
            <h2 className="font-display text-xl font-semibold">Sign in or create an account</h2>
            <label className="block">
              <span className="text-sm font-semibold text-ink-soft">Work email</span>
              <input
                type="email"
                required
                autoComplete="email"
                inputMode="email"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                placeholder="you@yourcompany.com"
                className="field mt-1.5"
              />
            </label>
            {error ? <Notice>{error}</Notice> : null}
            <button type="submit" className="btn-primary w-full" disabled={busy || !email.includes('@')}>
              {busy ? <Spinner /> : <Icon name="mail" className="size-4" />} Email me a sign-in code
            </button>
            <p className="text-xs leading-relaxed text-muted">
              By continuing you agree to our{' '}
              <Link href="/terms/" className="font-semibold text-brand-700 hover:underline">
                Terms of use
              </Link>{' '}
              (including Posting jobs) and{' '}
              <Link href="/privacy/" className="font-semibold text-brand-700 hover:underline">
                Privacy notice
              </Link>
              .
            </p>
          </form>
        ) : (
          <form onSubmit={verify} className="space-y-4">
            <h2 className="font-display text-xl font-semibold">Check your email</h2>
            <p className="text-sm text-muted">
              We sent a code to <span className="font-semibold text-ink">{email}</span>. Enter it below, or open the link in the email.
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
              <button type="button" className="font-semibold text-brand-700 hover:underline disabled:text-muted disabled:no-underline" disabled={busy} onClick={() => send()}>
                Send a new code
              </button>
            </div>
          </form>
        )}
      </div>
    </div>
  );
}
