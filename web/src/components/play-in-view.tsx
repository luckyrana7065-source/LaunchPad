'use client';

import { useEffect, useRef, type ReactNode } from 'react';

/**
 * Holds a looping picture (globals.css, .fx): it stands still while off screen, which saves battery,
 * and starts again from the beginning each time it scrolls into view. Without JavaScript it just plays.
 * The picture is decoration, so screen readers skip it.
 */
export function PlayInView({ className, children }: { className?: string; children: ReactNode }) {
  const ref = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const el = ref.current;
    if (!el || typeof IntersectionObserver === 'undefined') return;
    const observer = new IntersectionObserver(
      ([entry]) => {
        if (entry.isIntersecting) {
          for (const animation of el.getAnimations?.({ subtree: true }) ?? []) animation.currentTime = 0;
          el.removeAttribute('data-offscreen');
        } else {
          el.setAttribute('data-offscreen', '');
        }
      },
      { threshold: 0.3 },
    );
    observer.observe(el);
    return () => observer.disconnect();
  }, []);

  return (
    <div ref={ref} className={className} aria-hidden>
      {children}
    </div>
  );
}
