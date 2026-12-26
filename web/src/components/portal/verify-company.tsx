'use client';
import type { User } from '@supabase/supabase-js';
import { type FormEvent, useState } from 'react';
import { checkCompanyCode, sendCompanyCode, verifyCompany } from '@/lib/employer';
import { errorCode, errorMessage } from '@/lib/errors';
import { Icon } from '../icon';
import { signOut } from './use-session';
import { Notice, Spinner } from './ui';

const domainOf = (email: string) => email.split('@')[1]?.toLowerCase() ?? '';

/**
 * Proves the person works at the company: their sign-in email must be at the company's website.
 * Signing in by email just now is proof enough; otherwise a code goes to that work email.
 */
export function VerifyCompany({ user, onVerified }: { user: User; onVerified: () => void }) {
  const email = user.email ?? '';
  const [name, setName] = useState('');
  const [website, setWebsite] = useState(domainOf(email));
  const [challenge, setChallenge] = useState<string | null>(null);
  const [code, setCode] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<{ code: string; text: string } | null>(null);

  async function submit(e: FormEvent) {
    e.preventDefault();
    setBusy(true);
    setError(null);
    try {
      if (challenge) {
        await checkCompanyCode(challenge, code.trim());
      } else {
        try {
          await verifyCompany(name.trim(), website.trim());
        } catch (err) {
          // Signed in some other way (or over an hour ago): prove the email with a code instead.
          if ((await errorCode(err)) !== 'needs_code') throw err;
          setChallenge(await sendCompanyCode(email, name.trim(), website.trim()));
          setBusy(false);
          return;
        }
      }
      onVerified();
    } catch (err) {
      const c = await errorCode(err);
      setError({ code: c, text: errorMessage(c) });
    }
    setBusy(false);
  }

  const personal = error?.code === 'free_or_disposable' || error?.code === 'domain_mismatch';
  return (
    <div className="mx-auto max-w-xl">
      <div className="card p-7">
        <span className="flex size-12 items-center justify-center rounded-2xl bg-brand-50 text-brand-700">
          <Icon name="building" className="size-6" />
        </span>
        <h1 className="mt-5 font-display text-2xl font-semibold">Verify your company</h1>
        <p className="mt-2 text-muted">
          You’re signed in as <span className="font-semibold text-ink">{email}</span>. Tell us which company you hire for: your email must be at its website.
        </p>
        <form onSubmit={submit} className="mt-6 space-y-4">
          {challenge ? (
            <label className="block">
              <span className="text-sm font-semibold text-ink-soft">Code sent to {email}</span>
              <input
                required
                autoFocus
                inputMode="numeric"
                autoComplete="one-time-code"
                pattern="[0-9]{6}"
                maxLength={6}
                value={code}
                onChange={(e) => setCode(e.target.value.replace(/\D/g, ''))}
                className="field mt-1.5 text-center font-mono text-2xl tracking-[0.4em]"
              />
            </label>
          ) : (
            <>
              <label className="block">
                <span className="text-sm font-semibold text-ink-soft">Company name</span>
                <input required minLength={2} maxLength={120} value={name} onChange={(e) => setName(e.target.value)} placeholder="Acme Analytics Pvt Ltd" className="field mt-1.5" autoComplete="organization" />
              </label>
              <label className="block">
                <span className="text-sm font-semibold text-ink-soft">Company website</span>
                <input required value={website} onChange={(e) => setWebsite(e.target.value)} placeholder="acme.com" className="field mt-1.5" autoComplete="url" inputMode="url" />
              </label>
            </>
          )}
          {error ? <Notice>{error.text}</Notice> : null}
          <button type="submit" className="btn-primary w-full" disabled={busy}>
            {busy ? <Spinner /> : <Icon name="shield" className="size-4" />} {challenge ? 'Verify code' : 'Verify company'}
          </button>
          {personal ? (
            <button type="button" className="btn-ghost w-full" onClick={() => signOut()}>
              Sign in with my work email instead
            </button>
          ) : null}
        </form>
      </div>
      <p className="mt-4 text-center text-sm text-muted">If a colleague already verified your company, you’ll join it as a recruiter.</p>
    </div>
  );
}
