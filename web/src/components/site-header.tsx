import Link from 'next/link';
import { Icon } from './icon';
import { Logo } from './logo';

const NAV = [
  { href: '/#features', label: 'Features' },
  { href: '/#job-fit', label: 'Job Fit' },
  { href: '/jobs/', label: 'Open jobs' },
  { href: '/employers/', label: 'For employers' },
  { href: '/#pricing', label: 'Pricing' },
  { href: '/#faq', label: 'FAQ' },
];

/** The top bar on every public page. The phone menu is a <details>: it works without JavaScript. */
export function SiteHeader() {
  return (
    <header className="sticky top-0 z-40 border-b border-line/70 bg-paper/85 backdrop-blur-md supports-[backdrop-filter]:bg-paper/70">
      <a href="#main" className="sr-only focus:not-sr-only focus:absolute focus:top-2 focus:left-2 focus:z-50 focus:rounded-lg focus:bg-white focus:px-4 focus:py-2 focus:shadow-card">
        Skip to content
      </a>
      <div className="container-x flex h-16 items-center justify-between gap-4">
        <Logo className="h-[30px] w-auto sm:h-[35px]" />
        <nav aria-label="Main" className="hidden items-center gap-1 xl:flex">
          {NAV.map((n) => (
            <Link key={n.href} href={n.href} className="rounded-full px-3 py-2 text-[0.95rem] font-medium text-ink-soft transition hover:bg-brand-50 hover:text-brand-700">
              {n.label}
            </Link>
          ))}
        </nav>
        <div className="hidden items-center gap-2 xl:flex">
          <Link href="/employer/" className="btn-ghost min-h-10 px-4 text-sm">
            Employer login
          </Link>
          <Link href="/#download" className="btn-primary min-h-10 px-4 text-sm">
            Get the app
          </Link>
        </div>
        <details className="group relative xl:hidden">
          <summary className="flex size-11 cursor-pointer list-none items-center justify-center rounded-full border border-line bg-white [&::-webkit-details-marker]:hidden" aria-label="Menu">
            <Icon name="menu" className="size-5 group-open:hidden" />
            <Icon name="x" className="hidden size-5 group-open:block" />
          </summary>
          <nav aria-label="Main" className="absolute top-14 right-0 w-[min(20rem,calc(100vw-2.5rem))] rounded-2xl border border-line bg-white p-2 shadow-lift">
            {NAV.map((n) => (
              <Link key={n.href} href={n.href} className="block rounded-xl px-4 py-3 font-medium text-ink hover:bg-brand-50">
                {n.label}
              </Link>
            ))}
            <div className="mt-2 grid gap-2 border-t border-line p-2 pt-3">
              <Link href="/#download" className="btn-primary">
                Get the app
              </Link>
              <Link href="/employer/" className="btn-ghost">
                Employer login
              </Link>
            </div>
          </nav>
        </details>
      </div>
    </header>
  );
}
