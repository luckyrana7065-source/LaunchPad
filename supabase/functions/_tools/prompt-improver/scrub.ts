// Shared examples are people's own text. Before one is sent to the AI provider while drafting, contact
// details are removed and it is cut short. Nothing from an example may reach a pull request: findLeaks
// catches a draft or report that quotes one.
// The patterns mirror the app's crash-report scrubber (src/lib/observability/scrub.ts).

const EMAIL = /[A-Z0-9._%+-]+@[A-Z0-9.-]+\.[A-Z]{2,}/gi;
// Phone numbers: an optional +country code, then 10 or more digits with optional spaces or dashes.
const PHONE = /(?:\+\d{1,3}[\s-]?)?(?:\d[\s-]?){9,}\d/g;
// Bearer tokens and JWT-looking strings.
const TOKEN = /\b(?:Bearer\s+)?eyJ[\w-]+\.[\w-]+\.[\w-]+\b/g;
// Profile and other links identify a person as well as an email does.
const LINK = /\b(?:https?:\/\/|www\.)\S+|\b(?:linkedin|github)\.com\/\S+/gi;

/** Characters kept from each side (input, output) of a shared example. */
export const EXAMPLE_MAX_CHARS = 1500;

export function scrubText(text: string): string {
  return text.replace(TOKEN, '[token]').replace(LINK, '[link]').replace(EMAIL, '[email]').replace(PHONE, '[number]');
}

export function truncate(text: string, max = EXAMPLE_MAX_CHARS): string {
  return text.length <= max ? text : `${text.slice(0, max)} [cut]`;
}

export type SharedExample = { input: string; output: string };

/** What is actually sent to the provider for one example. */
export function prepareExample(raw: { input?: unknown; output?: unknown }): SharedExample {
  const side = (v: unknown) => truncate(scrubText(typeof v === 'string' ? v : ''));
  return { input: side(raw.input), output: side(raw.output) };
}

/** Words in a run that counts as quoting an example. */
export const LEAK_WORDS = 8;

const words = (s: string) => s.toLowerCase().match(/[\p{L}\p{N}]+/gu) ?? [];

function runsOf(text: string, size = LEAK_WORDS): Set<string> {
  const w = words(text);
  const out = new Set<string>();
  for (let i = 0; i + size <= w.length; i++) out.add(w.slice(i, i + size).join(' '));
  return out;
}

/**
 * Runs of LEAK_WORDS words that appear in both `text` and an example, ignoring runs that are
 * already in `allowed` (e.g. the current prompt, which an AI suggestion may echo).
 */
export function findLeaks(text: string, examples: SharedExample[], allowed = ''): string[] {
  const inText = runsOf(text);
  const ok = runsOf(allowed);
  const hits = new Set<string>();
  for (const ex of examples) {
    for (const run of runsOf(`${ex.input}\n${ex.output}`)) if (inText.has(run) && !ok.has(run)) hits.add(run);
  }
  return [...hits];
}

const UUID = /\b[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}\b/i;

/** True if the text has an id (user or call ids are UUIDs) or an email address. */
export function hasIdOrEmail(text: string): boolean {
  return UUID.test(text) || new RegExp(EMAIL.source, 'i').test(text);
}
