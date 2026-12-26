'use client';

import Link from 'next/link';

/** Shown inside the site's header and footer when a page can't be made right now (e.g. the database is busy). */
export default function SiteError({ reset }: { error: Error & { digest?: string }; reset: () => void }) {
  return (
    <div className="container-x flex min-h-[60vh] flex-col items-center justify-center py-24 text-center">
      <h1 className="text-3xl font-bold">We couldn’t load this page just now</h1>
      <p className="mt-3 max-w-md text-muted">It’s on our side, not yours. Try again in a moment, or see the other open jobs meanwhile.</p>
      <div className="mt-8 flex flex-wrap justify-center gap-3">
        <button type="button" onClick={reset} className="btn-primary">
          Try again
        </button>
        <Link href="/jobs/" className="btn-ghost">
          Open jobs
        </Link>
      </div>
    </div>
  );
}
