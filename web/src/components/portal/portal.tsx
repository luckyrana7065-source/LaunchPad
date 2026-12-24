'use client';
import { useCallback, useEffect, useState } from 'react';
import { type Company, myCompanies } from '@/lib/employer';
import { errorCode, errorMessage } from '@/lib/errors';
import { isConfigured } from '@/lib/supabase';
import { Dashboard } from './dashboard';
import { SignIn } from './sign-in';
import { Notice, Spinner } from './ui';
import { useSession } from './use-session';
import { VerifyCompany } from './verify-company';

const ORG_KEY = 'naukriswitch.employer.org';

/** The employer portal: sign in, verify the company once, then manage its job links. */
export function EmployerPortal() {
  const { loading, user } = useSession();
  const [companies, setCompanies] = useState<Company[] | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [current, setCurrent] = useState<string | null>(null);

  const load = useCallback(async (userId: string) => {
    try {
      const list = await myCompanies(userId);
      const saved = window.localStorage.getItem(ORG_KEY);
      setCurrent(list.find((c) => c.id === saved)?.id ?? list[0]?.id ?? null);
      setCompanies(list);
    } catch (e) {
      setError(errorMessage(await errorCode(e)));
      setCompanies([]);
    }
  }, []);

  useEffect(() => {
    if (!user) return;
    let active = true;
    myCompanies(user.id)
      .then((list) => {
        if (!active) return;
        const saved = window.localStorage.getItem(ORG_KEY);
        setCurrent(list.find((c) => c.id === saved)?.id ?? list[0]?.id ?? null);
        setCompanies(list);
      })
      .catch(async (e) => {
        if (!active) return;
        setError(errorMessage(await errorCode(e)));
        setCompanies([]);
      });
    return () => {
      active = false;
    };
  }, [user]);

  if (!isConfigured) return <Notice tone="warn">{errorMessage('not_configured')}</Notice>;
  if (loading || (user && companies === null)) {
    return (
      <div className="flex justify-center py-24 text-brand-600" aria-label="Loading">
        <Spinner className="size-8" />
      </div>
    );
  }
  if (!user) return <SignIn />;
  if (error) return <Notice>{error}</Notice>;
  const company = companies?.find((c) => c.id === current);
  if (!company) return <VerifyCompany user={user} onVerified={() => load(user.id)} />;

  return (
    <div className="space-y-6">
      {companies && companies.length > 1 ? (
        <label className="flex items-center gap-3 text-sm font-semibold text-ink-soft">
          Company
          <select
            className="field w-auto py-2"
            value={company.id}
            onChange={(e) => {
              setCurrent(e.target.value);
              window.localStorage.setItem(ORG_KEY, e.target.value);
            }}
          >
            {companies.map((c) => (
              <option key={c.id} value={c.id}>
                {c.name}
              </option>
            ))}
          </select>
        </label>
      ) : null}
      <Dashboard key={company.id} company={company} />
    </div>
  );
}
