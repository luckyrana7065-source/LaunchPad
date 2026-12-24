import { isNetworkError } from '../errors';
import { isMissingFunction, runQuery } from '../query';
import { assertConfigured, supabase } from '../supabase';

/** What the database function `my_screen` can answer (supabase/migrations/20270105000001_scale.sql). */
export type ScreenPart = 'goal' | 'fit' | 'jobs' | 'resumes' | 'streak' | 'gaps' | 'badges' | 'sprints' | 'interviews' | 'interviewsLeft' | 'banners' | 'catalog';
type Answer = Partial<Record<ScreenPart, unknown>>;

/** Long enough for everything a screen asks for as it opens, too short to notice. */
const GATHER_MS = 10;

let gathering: { parts: Set<ScreenPart>; answer: Promise<Answer> } | null = null;
// The database doesn't have the function yet: read each part by itself until the app restarts.
let missing = false;

/**
 * One part of the signed-in person's data. Parts asked for together (Home needs nine) travel as one
 * request, instead of one each. `direct` reads the same rows by themselves, for a database without
 * the function, and for when it can't answer: then one broken part doesn't take the others with it.
 */
export async function screenPart<T>(part: ScreenPart, direct: () => Promise<T>): Promise<T> {
  assertConfigured();
  if (!missing) {
    gathering ??= gather();
    gathering.parts.add(part);
    const answer = await gathering.answer;
    if (part in answer) return answer[part] as T;
  }
  return direct();
}

function gather() {
  const parts = new Set<ScreenPart>();
  const answer = new Promise((send) => setTimeout(send, GATHER_MS)).then(() => {
    gathering = null;
    return ask([...parts]);
  });
  return { parts, answer };
}

async function ask(parts: ScreenPart[]): Promise<Answer> {
  try {
    return await runQuery<Answer>(() => supabase.rpc('my_screen', { parts }, { get: true }));
  } catch (err) {
    // No connection, or a server in trouble: asking for each part as well would only make it worse.
    if (isNetworkError(err) || ((err as { status?: number }).status ?? 0) >= 500) throw err;
    missing ||= isMissingFunction(err);
    return {};
  }
}

/** For tests. */
export function resetScreen() {
  gathering = null;
  missing = false;
}
