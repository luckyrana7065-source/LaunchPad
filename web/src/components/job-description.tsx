import { describeJob, type DescBlock, type DescSpan } from '../../../supabase/functions/_shared/contracts/job-description.ts';

function Spans({ spans }: { spans: DescSpan[] }) {
  return spans.map((s, i) =>
    s.style === 'bold' ? (
      <strong key={i} className="font-semibold text-ink">
        {s.text}
      </strong>
    ) : s.style === 'italic' ? (
      <em key={i}>{s.text}</em>
    ) : s.style === 'link' && s.href ? (
      <a key={i} href={s.href} target="_blank" rel="nofollow ugc noopener noreferrer" className="font-medium break-words text-brand-600 underline underline-offset-2 hover:text-brand-700">
        {s.text}
      </a>
    ) : (
      <span key={i}>{s.text}</span>
    ),
  );
}

function Block({ block }: { block: DescBlock }) {
  switch (block.kind) {
    case 'heading':
      return <h3 className="mt-8 text-base font-bold text-ink first:mt-0">{block.text}</h3>;
    case 'paragraph':
      return (
        <p className="mt-3 first:mt-0">
          {block.lines.map((line, j) => (
            <span key={j}>
              {j > 0 ? <br /> : null}
              <Spans spans={line} />
            </span>
          ))}
        </p>
      );
    case 'note':
      return (
        <p className="mt-3 text-[0.95rem] text-muted italic first:mt-0">
          <Spans spans={block.spans} />
        </p>
      );
    case 'facts':
      return (
        <dl className="mt-3 space-y-1 first:mt-0">
          {block.items.map((f, j) => (
            <div key={j}>
              <dt className="inline font-semibold text-ink">{f.label}:</dt> <dd className="inline">{<Spans spans={f.value} />}</dd>
            </div>
          ))}
        </dl>
      );
    case 'bullets':
      return (
        <ul className="mt-3 list-disc space-y-2 pl-5 marker:text-brand-600 first:mt-0">
          {block.items.map((item, j) => (
            <li key={j} className="pl-1">
              <Spans spans={item} />
            </li>
          ))}
        </ul>
      );
    case 'steps':
      return (
        <ol start={block.start} className="mt-3 list-decimal space-y-2 pl-6 marker:font-semibold marker:text-brand-600 first:mt-0">
          {block.items.map((item, j) => (
            <li key={j} className="pl-1">
              <Spans spans={item} />
            </li>
          ))}
        </ol>
      );
  }
}

/**
 * A job post laid out for reading, by the same rules as the app's job page
 * (supabase/functions/_shared/contracts/job-description.ts): headings in bold, real lists, facts with
 * the label in bold, the years and pay in bold, notes in italics, and links underlined (the only
 * underlined text). Lines are kept to a comfortable reading width.
 */
export function JobDescription({ text, title }: { text: string; title: string }) {
  return (
    <div className="max-w-[70ch] text-base leading-7 text-ink-soft">
      {describeJob(text, title).map((block, i) => (
        <Block key={i} block={block} />
      ))}
    </div>
  );
}
