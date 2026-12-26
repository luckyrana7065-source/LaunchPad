import Link from 'next/link';
import { SiteFooter } from '@/components/site-footer';
import { SiteHeader } from '@/components/site-header';

export default function NotFound() {
  return (
    <>
      <SiteHeader />
      <main id="main" className="container-x flex min-h-[60vh] flex-col items-center justify-center py-24 text-center">
        <p className="font-display text-7xl font-extrabold text-brand-200">404</p>
        <h1 className="mt-4 text-3xl font-bold">This page has switched jobs</h1>
        <p className="mt-3 max-w-md text-muted">The page you were looking for isn’t here. Try the home page or the open jobs.</p>
        <div className="mt-8 flex flex-wrap justify-center gap-3">
          <Link href="/" className="btn-primary">
            Home
          </Link>
          <Link href="/jobs/" className="btn-ghost">
            Open jobs
          </Link>
        </div>
      </main>
      <SiteFooter />
    </>
  );
}
