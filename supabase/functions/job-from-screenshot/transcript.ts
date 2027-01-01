// A job's description is the posting's own text. The reading model copies it into descriptionText
// along with the other fields, and on a long post it can skip the copy: on 2027-01-01 a job found on
// InMobi's board showed the single word "placeholder" where its 6,000-character post should be. A
// copy that stands in for the text, or isn't the post's own words, is not kept. Pure, no I/O.
import type { ExtractedJob } from '../_shared/contracts/job.ts';

/** Stands in for the text instead of being it: "placeholder", "[Job description]", "N/A", "…". */
const STAND_IN = /^[\s\p{P}\p{S}]*(?:placeholder|(?:the |full )?(?:job )?description(?: text)?|n\/?a|none|null|tbd)?[\s\p{P}\p{S}]*$/iu;
const LOREM = /^[\s\p{P}]*lorem ipsum/iu;

/** Share of a copy's words that must be the post's: below it, the copy says things the post doesn't. */
export const MIN_OWN_WORDS = 0.85;
/** A copy of a long post with under this share of its words is a summary, or its first lines only. */
export const MIN_SHARE = 0.2;
/** Posts shorter than this many words are too short to judge a copy's length by. */
export const LONG_POST_WORDS = 80;

const words = (s: string) => s.normalize('NFKC').toLowerCase().match(/[\p{L}\p{N}]+/gu) ?? [];

/** Whether a description is missing, or only stands in for one. */
export function isStandIn(text: string | null | undefined): boolean {
  return !text || STAND_IN.test(text) || LOREM.test(text);
}

/** Whether `copy` is the post's own text: its words are the post's, and most of them. */
export function isCopyOf(copy: string, post: string): boolean {
  if (isStandIn(copy)) return false;
  const mine = words(copy);
  const theirs = words(post);
  const known = new Set(theirs);
  if (mine.filter((w) => known.has(w)).length < MIN_OWN_WORDS * mine.length) return false;
  return theirs.length < LONG_POST_WORDS || mine.length >= MIN_SHARE * theirs.length;
}

/**
 * The description to keep. `post` is the posting as text when it came as text (pasted, or read from
 * a page), or null when it came as screenshots. A copy that isn't the post's is replaced by the post.
 * From screenshots there is nothing to check it against, so a stand-in is dropped: the job shows no
 * description rather than a wrong one.
 */
export function keptDescription(copy: string | null | undefined, post: string | null): string | null {
  const text = post?.trim();
  if (!text) return isStandIn(copy) ? null : copy!;
  return copy && isCopyOf(copy, text) ? copy : text;
}

/** The job as read, with the description `keptDescription` keeps. */
export function withPostText(job: ExtractedJob, post: string | null): ExtractedJob {
  return { ...job, descriptionText: keptDescription(job.descriptionText, post) ?? '' };
}
