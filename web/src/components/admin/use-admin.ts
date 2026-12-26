'use client';
import { useEffect, useState } from 'react';
import { isAdmin } from '@/lib/employer';
import { useSession } from '../portal/use-session';

/** Whether the signed-in person is an admin: null while asking. The database checks again for every number. */
export function useAdmin(): { loading: boolean; email: string | null; admin: boolean | null; error: unknown } {
  const { loading, user } = useSession();
  const id = user?.id;
  const [answer, setAnswer] = useState<{ id: string; admin: boolean | null; error: unknown } | null>(null);
  useEffect(() => {
    if (!id) return;
    let active = true;
    isAdmin().then(
      (admin) => active && setAnswer({ id, admin, error: null }),
      (error) => active && setAnswer({ id, admin: null, error }),
    );
    return () => {
      active = false;
    };
  }, [id]);
  const mine = answer && answer.id === id ? answer : null;
  return { loading: loading || (!!id && !mine), email: user?.email ?? null, admin: mine?.admin ?? null, error: mine?.error ?? null };
}
