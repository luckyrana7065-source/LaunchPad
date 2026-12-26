import { colorIndex, initials } from '../../../src/lib/initials.ts';

/** The app's four soft tints (src/components/ui/company-mark.tsx): background, then the letters' colour. */
const TONES = ['bg-brand-50 text-brand-700', 'bg-good-soft text-good', 'bg-[#fff1ea] text-spark-ink', 'bg-warn-soft text-warn'] as const;

/** A company as a square with its initials, never its logo, in the same tint as in the app. */
export function CompanyMark({ name, size = 'md' }: { name: string | null; size?: 'md' | 'lg' }) {
  const letters = initials(name ?? '') || '•';
  const tone = TONES[colorIndex(name ?? '') % TONES.length];
  const box = size === 'lg' ? 'size-14 rounded-xl text-xl' : 'size-12 rounded-lg text-base';
  return (
    <div aria-hidden className={`flex shrink-0 items-center justify-center font-bold ${box} ${tone}`}>
      {letters}
    </div>
  );
}
