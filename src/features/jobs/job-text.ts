import { MAX_JOB_TEXT_CHARS, MIN_JOB_TEXT_CHARS } from '@contracts/ai-api';

export type JobTextCheck = 'ok' | 'empty' | 'link' | 'short';

const LINK = /(?:https?:\/\/|www\.)\S+/gi;

/**
 * Whether pasted text can be a job post. A link on its own is the easy mistake ("Share" copies one):
 * it is told apart from text that is just too short, because what to do next is different.
 */
export function checkJobText(raw: string): JobTextCheck {
  const text = raw.trim();
  if (!text) return 'empty';
  if (text.length >= MIN_JOB_TEXT_CHARS && text.replace(LINK, '').trim().length >= MIN_JOB_TEXT_CHARS / 2) return 'ok';
  return text.search(LINK) >= 0 ? 'link' : 'short';
}

/** The box holds this many characters; the server takes no more. */
export const isJobTextFull = (raw: string) => raw.length >= MAX_JOB_TEXT_CHARS;
