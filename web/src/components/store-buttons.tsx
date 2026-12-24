import { SITE } from '@/lib/site';

function StoreBadge({ href, store, line }: { href: string; store: string; line: string }) {
  const body = (
    <>
      <span className="text-[0.68rem] leading-none font-medium opacity-80">{href ? line : 'Coming soon on'}</span>
      <span className="font-display text-base leading-tight font-semibold">{store}</span>
    </>
  );
  const cls = 'flex min-h-12 min-w-40 flex-col justify-center rounded-xl px-4 py-2 text-left';
  return href ? (
    <a href={href} className={`${cls} bg-ink text-white transition hover:bg-ink-soft`} rel="noopener">
      {body}
    </a>
  ) : (
    <span className={`${cls} border border-dashed border-current/30 opacity-90`} aria-label={`${store}: coming soon`}>
      {body}
    </span>
  );
}

/** Google Play and the App Store; "Coming soon" until their links are set (web/.env.example). */
export function StoreButtons({ className = '' }: { className?: string }) {
  return (
    <div className={`flex flex-wrap gap-3 ${className}`}>
      <StoreBadge href={SITE.playStoreUrl} store="Google Play" line="Get it on" />
      <StoreBadge href={SITE.appStoreUrl} store="App Store" line="Download on the" />
    </div>
  );
}
