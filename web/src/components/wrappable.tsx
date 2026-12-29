import { Fragment } from 'react';
import { wrapPoints } from '@/lib/format';

/** Text that may wrap after a "/" or "_" (wrapPoints): a <wbr> there, nothing a screen reader hears. */
export function Wrappable({ text }: { text: string }) {
  return wrapPoints(text).map((part, i) => (
    <Fragment key={i}>
      {i > 0 ? <wbr /> : null}
      {part}
    </Fragment>
  ));
}
