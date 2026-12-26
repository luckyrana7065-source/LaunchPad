import Link from 'next/link';
import type { LegalDoc, LegalSection } from '@/lib/legal';

const slug = (s: string) => s.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '');

export function LegalPage({ doc, extra = [], other }: { doc: LegalDoc; extra?: LegalSection[]; other: { href: string; label: string } }) {
  const sections = [...doc.sections, ...extra];
  return (
    <div className="container-x grid gap-12 py-14 lg:grid-cols-[16rem_1fr]">
      <nav aria-label="On this page" className="hidden lg:block">
        <div className="sticky top-24 space-y-1 text-sm">
          <p className="mb-3 font-semibold text-ink">On this page</p>
          {sections.map((s) => (
            <a key={s.heading} href={`#${slug(s.heading)}`} className="block rounded-lg px-3 py-1.5 text-muted hover:bg-brand-50 hover:text-brand-700">
              {s.heading}
            </a>
          ))}
        </div>
      </nav>
      <article className="max-w-3xl">
        <h1 className="text-3xl font-bold">{doc.title}</h1>
        <p className="mt-3 text-muted">{doc.updated}</p>
        {doc.draft ? <p className="mt-4 rounded-xl bg-warn-soft px-4 py-3 text-sm font-medium text-warn">{doc.draft}</p> : null}
        {sections.map((s) => (
          <section key={s.heading} className="mt-10" aria-labelledby={slug(s.heading)}>
            <h2 id={slug(s.heading)} className="text-2xl font-semibold">
              {s.heading}
            </h2>
            <div className="mt-4 space-y-4 leading-relaxed text-ink-soft">
              {s.paragraphs.map((p) => (
                <p key={p}>{p}</p>
              ))}
            </div>
          </section>
        ))}
        <p className="mt-14 border-t border-line pt-6 text-muted">
          See also our{' '}
          <Link href={other.href} className="font-semibold text-brand-700 hover:underline">
            {other.label}
          </Link>
          .
        </p>
      </article>
    </div>
  );
}
