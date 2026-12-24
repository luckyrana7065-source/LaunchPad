'use client';
import { type ReactNode, useEffect, useRef } from 'react';
import { Icon } from '../icon';

export function Notice({ tone = 'bad', children }: { tone?: 'bad' | 'good' | 'info' | 'warn'; children: ReactNode }) {
  const cls = { bad: 'bg-bad-soft text-bad', good: 'bg-good-soft text-good', info: 'bg-brand-50 text-brand-700', warn: 'bg-warn-soft text-warn' }[tone];
  return (
    <p role={tone === 'bad' ? 'alert' : 'status'} className={`rounded-xl px-4 py-3 text-sm font-medium ${cls}`}>
      {children}
    </p>
  );
}

export function Spinner({ className = 'size-4' }: { className?: string }) {
  return <span aria-hidden className={`inline-block animate-spin rounded-full border-2 border-current border-r-transparent ${className}`} />;
}

/** A modal (the browser's own <dialog>: focus kept inside, Esc closes). */
export function Modal({ open, title, onClose, children }: { open: boolean; title: string; onClose: () => void; children: ReactNode }) {
  const ref = useRef<HTMLDialogElement>(null);
  useEffect(() => {
    const d = ref.current;
    if (!d) return;
    if (open && !d.open) d.showModal();
    if (!open && d.open) d.close();
  }, [open]);
  return (
    <dialog
      ref={ref}
      onClose={onClose}
      aria-labelledby="modal-title"
      className="m-auto w-[min(36rem,calc(100vw-2rem))] rounded-2xl border border-line bg-white p-0 text-ink shadow-lift backdrop:bg-ink/40 backdrop:backdrop-blur-sm"
    >
      {open ? (
        <div className="p-6">
          <div className="flex items-start justify-between gap-4">
            <h2 id="modal-title" className="font-display text-xl font-semibold">
              {title}
            </h2>
            <button type="button" onClick={onClose} className="flex size-9 items-center justify-center rounded-full hover:bg-paper" aria-label="Close">
              <Icon name="x" className="size-5" />
            </button>
          </div>
          <div className="mt-4">{children}</div>
        </div>
      ) : null}
    </dialog>
  );
}
