'use client';
import Link from 'next/link';
import { SITE_HOST } from '@/lib/site';
import { Logo } from '../logo';
import { useAdmin } from '../admin/use-admin';
import { signOut } from './use-session';

export function PortalHeader() {
  const { email, admin } = useAdmin();
  return (
    <header className="border-b border-line bg-white">
      <div className="container-x flex h-16 items-center justify-between gap-4">
        <div className="flex items-center gap-3">
          <Logo employers href="/employer/" label="Employer portal home" className="h-[17px] w-auto sm:h-[25px]" />
        </div>
        <div className="flex items-center gap-2 text-sm">
          <Link href="/employers/" className="hidden rounded-full px-3 py-2 font-medium text-ink-soft hover:bg-brand-50 sm:inline">
            Help
          </Link>
          {admin ? (
            <Link href="/admin/" className="rounded-full px-3 py-2 font-medium text-ink-soft hover:bg-brand-50">
              Dashboard
            </Link>
          ) : null}
          {email ? (
            <>
              <span className="hidden max-w-48 truncate text-muted md:inline">{email}</span>
              <button type="button" onClick={() => signOut()} className="btn-ghost min-h-9 shrink-0 px-3 text-sm sm:px-4">
                Sign out
              </button>
            </>
          ) : (
            <Link href="/" className="btn-ghost hidden min-h-9 px-4 text-sm sm:inline-flex">
              {SITE_HOST}
            </Link>
          )}
        </div>
      </div>
    </header>
  );
}
