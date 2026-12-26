'use client';
import Link from 'next/link';
import { type FormEvent, useCallback, useEffect, useState } from 'react';
import { errorCode, errorMessage } from '@/lib/errors';
import { confirmPayment, type MyPlan, myPlan, paymentsOpen, payOrder, type ProPlan, startOrder } from '@/lib/pro';
import { PRICES, SITE } from '@/lib/site';
import { isConfigured } from '@/lib/supabase';
import { Icon } from './icon';
import { CodeSignIn } from './portal/code-sign-in';
import { Notice, Spinner } from './portal/ui';
import { signOut, useSession } from './portal/use-session';

const PLANS: { id: ProPlan; title: string; price: number; note: string; description: string }[] = [
  { id: 'pro_monthly', title: '1 month', price: PRICES.proMonthly, note: 'Try Pro for a month', description: 'Pro for 1 month' },
  {
    id: 'pro_6_months',
    title: '6 months',
    price: PRICES.proSixMonths,
    note: `Save ₹${(PRICES.proMonthly * 6 - PRICES.proSixMonths).toLocaleString('en-IN')}`,
    description: 'Pro for 6 months',
  },
];

const dateOf = (iso: string) => new Date(iso).toLocaleDateString('en-IN', { day: 'numeric', month: 'long', year: 'numeric' });

/** Sign in with the app account's email (a code; no new accounts here), then pay for a Pro pass. */
export function ProCheckout() {
  const { loading, user } = useSession();
  const [open, setOpen] = useState<boolean | null>(null);
  useEffect(() => {
    if (!isConfigured) return;
    // Unsure (slow or failed): show the checkout; ordering says so if payments are off.
    const timer = setTimeout(() => setOpen((v) => v ?? true), 5000);
    paymentsOpen().then(setOpen, () => setOpen(true));
    return () => clearTimeout(timer);
  }, []);
  if (!isConfigured) return <Notice>{errorMessage('not_configured')}</Notice>;
  if (loading || open === null) return <div className="flex justify-center"><Spinner className="size-6" /></div>;
  if (!open) {
    return (
      <div className="mx-auto max-w-md">
        <Notice tone="info">Pro opens soon. Until then, everything in the free plan is yours to use in the app.</Notice>
      </div>
    );
  }
  return user ? <Buy email={user.email ?? ''} /> : (
    <CodeSignIn
      title="Sign in to buy Pro"
      intro="Use the email of your NaukriSwitch account (the one you sign in to the app with, or your Google account’s)."
      path="/pro/"
    />
  );
}

function Buy({ email }: { email: string }) {
  const [plan, setPlan] = useState<MyPlan | null>(null);
  const [choice, setChoice] = useState<ProPlan>('pro_6_months');
  // Back from a bank page that took the whole tab (?order=…): that order is confirmed once.
  const [returned] = useState(() => (typeof window === 'undefined' ? null : new URLSearchParams(window.location.search).get('order')));
  const [busy, setBusy] = useState(returned !== null);
  const [error, setError] = useState<string | null>(null);
  const [paidUntil, setPaidUntil] = useState<string | null>(null);
  const [phone, setPhone] = useState('');

  const load = useCallback(() => {
    myPlan().then(setPlan, async (e) => setError(errorMessage(await errorCode(e))));
  }, []);
  useEffect(load, [load]);

  useEffect(() => {
    if (!returned) return;
    window.history.replaceState(null, '', window.location.pathname);
    confirmPayment({ orderId: returned })
      .then(({ proUntil }) => setPaidUntil(proUntil))
      .catch(async (e) => {
        const code = await errorCode(e);
        setError(code === 'not_paid' ? errorMessage('not_completed') : errorMessage(code));
      })
      .finally(() => setBusy(false));
  }, [returned]);

  async function pay(e: FormEvent) {
    e.preventDefault();
    setBusy(true);
    setError(null);
    try {
      const chosen = PLANS.find((p) => p.id === choice)!;
      const order = await startOrder(choice, phone);
      const done = await payOrder(order, chosen.description);
      if (!done) return; // closed without paying
      try {
        const { proUntil } = await confirmPayment(done.proof);
        setPaidUntil(proUntil);
        load();
      } catch (err) {
        const code = await errorCode(err);
        // Closed without paying: back to the plans, no alarm.
        if (code === 'not_paid' && done.closed) return;
        setError(errorMessage(code === 'not_paid' ? 'not_completed' : code));
      }
    } catch (err) {
      setError(errorMessage(await errorCode(err)));
    } finally {
      setBusy(false);
    }
  }

  if (paidUntil) {
    return (
      <div className="card mx-auto max-w-md p-7 text-center">
        <span className="mx-auto flex size-14 items-center justify-center rounded-full bg-good-soft text-good">
          <Icon name="check" className="size-7" />
        </span>
        <h2 className="mt-4 font-display text-2xl font-semibold">You’re on Pro</h2>
        <p className="mt-2 text-muted">Until {dateOf(paidUntil)}. Open the app (pull down to refresh if it’s already open) and it’s there. The payment service emails your receipt.</p>
      </div>
    );
  }

  return (
    <form onSubmit={pay} className="mx-auto max-w-2xl space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3 text-sm text-muted">
        <span>
          Signed in as <span className="font-semibold text-ink">{email}</span>
        </span>
        <button type="button" onClick={() => signOut()} className="font-semibold text-brand-700 hover:underline">
          Not you? Sign out
        </button>
      </div>
      {plan?.pro && plan.proUntil ? (
        <Notice tone="good">You have Pro until {dateOf(plan.proUntil)}. Buying again adds the time on after that date.</Notice>
      ) : null}
      <fieldset className="grid gap-4 sm:grid-cols-2">
        <legend className="sr-only">Choose your Pro pass</legend>
        {PLANS.map((p) => (
          <label key={p.id} className={`card cursor-pointer p-6 transition ${choice === p.id ? 'ring-2 ring-brand-600' : 'hover:bg-brand-50'}`}>
            <input type="radio" name="plan" value={p.id} checked={choice === p.id} onChange={() => setChoice(p.id)} className="sr-only" />
            <span className="flex items-center justify-between">
              <span className="font-display text-lg font-semibold">{p.title}</span>
              {choice === p.id ? <Icon name="check" className="size-5 text-brand-700" /> : null}
            </span>
            <span className="mt-3 block font-display text-4xl font-bold">₹{p.price.toLocaleString('en-IN')}</span>
            <span className="mt-1 block text-sm text-muted">{p.note}</span>
          </label>
        ))}
      </fieldset>
      <label className="block">
        <span className="text-sm font-semibold">Mobile number</span>
        <input
          type="tel"
          required
          autoComplete="tel-national"
          inputMode="tel"
          value={phone}
          onChange={(e) => setPhone(e.target.value)}
          placeholder="98765 43210"
          className="field mt-1.5"
        />
        <span className="mt-1 block text-xs text-muted">The payment service needs it for this payment. We don’t keep it.</span>
      </label>
      {error ? <Notice>{error}</Notice> : null}
      <button type="submit" disabled={busy || plan === null} className="btn-primary min-h-12 w-full text-base">
        {busy ? <Spinner /> : <Icon name="lock" className="size-4" />} Pay ₹{PLANS.find((p) => p.id === choice)!.price.toLocaleString('en-IN')} securely
      </button>
      <p className="text-center text-xs leading-relaxed text-muted">
        Paid once with UPI, card or net banking through Cashfree Payments. It doesn’t renew by itself, and payments are final:{' '}
        <Link href="/refunds/" className="font-semibold text-brand-700 hover:underline">
          payments policy
        </Link>
        . Questions: {SITE.email}
      </p>
    </form>
  );
}
