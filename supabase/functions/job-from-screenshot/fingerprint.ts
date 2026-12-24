// De-duplication key for user-submitted jobs (jobs_fingerprint_unique).
// One person adding the same posting again, from a different app or crop,
// should land on the same row; two different postings should not. Rows are
// never shared between people: what one person submits (an apply link, a
// description) must not be shown to another as if it came from their own scan.
import type { NormalizedJob } from './normalize.ts';

/** Bump when the recipe changes, so old and new keys never collide by accident. */
export const FINGERPRINT_VERSION = 'v1';
/** The per-person key. v1 rows (shared by everyone who scanned the posting) are kept for those already linked. */
export const OWN_FINGERPRINT_VERSION = 'v2';
/** How much of the description identifies a posting whose company isn't visible. */
export const DESCRIPTION_SAMPLE_CHARS = 500;

/**
 * Lowercase, accents folded, punctuation stripped, whitespace collapsed:
 * "Data Analyst – Fresher (Remote)" and "data analyst fresher remote" match.
 */
export function canonical(value: string | null | undefined): string {
  if (!value) return '';
  return value
    .normalize('NFKD')
    .replace(/\p{M}+/gu, '')
    .toLowerCase()
    .replace(/[^\p{L}\p{N}]+/gu, ' ')
    .trim();
}

export async function sha256Hex(text: string): Promise<string> {
  const digest = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(text));
  return Array.from(new Uint8Array(digest), (b) => b.toString(16).padStart(2, '0')).join('');
}

/**
 * SHA-256 hex of `company|title|location`, canonicalized. Without a company,
 * a hash of the start of the description stands in for it, so two
 * "Sales Executive, Mumbai" posts from unknown companies stay separate.
 * Returns null when there is nothing to tell postings apart (no company and
 * no description): such jobs are never merged.
 */
export async function jobFingerprint(job: Pick<NormalizedJob, 'company_name' | 'title' | 'location' | 'description_text'>): Promise<string | null> {
  const title = canonical(job.title);
  const location = canonical(job.location);
  let company = canonical(job.company_name);
  if (!company) {
    const sample = canonical(job.description_text).slice(0, DESCRIPTION_SAMPLE_CHARS);
    if (!sample) return null;
    company = `~desc:${await sha256Hex(sample)}`;
  }
  return sha256Hex(`${FINGERPRINT_VERSION}|${company}|${title}|${location}`);
}

/** This person's key for a posting, from its jobFingerprint. */
export function ownFingerprint(userId: string, posting: string): Promise<string> {
  return sha256Hex(`${OWN_FINGERPRINT_VERSION}|${userId}|${posting}`);
}

/** A row saved under the old key, which other people may be linked to: it must never be changed. */
export async function isSharedRow(job: NormalizedJob, fingerprint: unknown): Promise<boolean> {
  return fingerprint != null && fingerprint === (await jobFingerprint(job));
}
