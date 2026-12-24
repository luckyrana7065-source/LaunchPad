import type { ReactNode } from 'react';

export function SectionHeading({ eyebrow, title, children, center = true, id }: { eyebrow?: string; title: ReactNode; children?: ReactNode; center?: boolean; id?: string }) {
  return (
    <div className={`max-w-2xl ${center ? 'mx-auto text-center' : ''}`}>
      {eyebrow ? <p className="eyebrow">{eyebrow}</p> : null}
      <h2 id={id} className="mt-3 text-3xl font-bold text-ink sm:text-4xl">
        {title}
      </h2>
      {children ? <div className="mt-4 text-lg leading-relaxed text-muted">{children}</div> : null}
    </div>
  );
}
