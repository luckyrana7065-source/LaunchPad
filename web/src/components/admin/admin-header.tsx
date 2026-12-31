'use client';
import Link from 'next/link';
import { Logo } from '../logo';
import { signOut } from '../portal/use-session';
import { useAdmin } from './use-admin';

export function AdminHeader() {
  const { email, admin } = useAdmin();
  return (
    <header className="border-b border-line bg-white">
      <div className="container-x flex flex-wrap items-center justify-between gap-x-4 gap-y-1 py-3">
        <Logo className="h-[25px] w-auto sm:h-[35px]" />
        <nav aria-label="Admin" className="-mx-2 flex flex-wrap items-center text-sm sm:mx-0 sm:gap-2">
          {admin ? (
            <>
              <Link href="/admin/" aria-current="page" className="rounded-full bg-brand-50 px-3 py-2 font-semibold text-brand-700">
                Dashboard
              </Link>
              <Link href="/employer/admin/" className="rounded-full px-3 py-2 font-medium whitespace-nowrap text-ink-soft hover:bg-brand-50">
                Review jobs
              </Link>
            </>
          ) : null}
          {email ? (
            <button type="button" onClick={() => signOut()} title={email} className="rounded-full px-3 py-2 font-medium whitespace-nowrap text-ink-soft hover:bg-brand-50">
              Sign out
            </button>
          ) : null}
        </nav>
      </div>
    </header>
  );
}
