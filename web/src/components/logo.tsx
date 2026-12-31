import Link from 'next/link';

/** The lockup (mark and name). `dark`: the version for indigo or dark backgrounds. */
export function Logo({
  dark = false,
  href = '/',
  label = 'Aspirole home',
  className = 'h-[35px] w-auto sm:h-10',
  employers = false,
}: {
  dark?: boolean;
  href?: string;
  label?: string;
  className?: string;
  /** The employer portal's lockup: "Aspirole Employers". */
  employers?: boolean;
}) {
  const src = employers ? (dark ? '/brand/employer-logo-on-dark.svg' : '/brand/employer-logo.svg') : dark ? '/logo-on-dark.svg' : '/logo.svg';
  return (
    <Link href={href} aria-label={label} className="inline-flex shrink-0 items-center rounded-md">
      {/* eslint-disable-next-line @next/next/no-img-element -- an SVG needs no resizing */}
      <img src={src} alt={employers ? 'Aspirole Employers' : 'Aspirole'} width={employers ? 294 : 186} height={employers ? 29 : 35} className={className} />
    </Link>
  );
}
