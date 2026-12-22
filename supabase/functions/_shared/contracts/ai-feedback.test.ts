// Jest test (server project). The reference lets `deno check` type the globals too.
/// <reference types="npm:@types/jest@30" />
import { readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { AI_FEATURES } from './ai-api.ts';
import {
  AI_FEEDBACK_REASONS,
  AI_FEEDBACK_VERDICTS,
  AiFeedbackSchema,
  FEEDBACK_EXAMPLE_MAX_CHARS,
  FEEDBACK_EXAMPLE_RETENTION_DAYS,
  promptVersion,
} from './ai-feedback.ts';

const CALL = '7c9e6679-7425-40de-944b-e07fc1f90ae7';
const MIGRATIONS_DIR = join(__dirname, '../../../migrations');
const FEEDBACK_FILE = '20261224000001_ai_feedback.sql';
const MIGRATION = readFileSync(join(MIGRATIONS_DIR, FEEDBACK_FILE), 'utf8');
/** Migrations after the one that made the table, which may replace a check (e.g. a new AI feature). */
const LATER = readdirSync(MIGRATIONS_DIR)
  .filter((f) => f.endsWith('.sql') && f > FEEDBACK_FILE)
  .sort()
  .map((f) => readFileSync(join(MIGRATIONS_DIR, f), 'utf8'))
  .join('\n');

/** The quoted words inside the latest `check (<column> in (...))` of the feedback table. */
function checkList(column: string): string[] {
  const replaced = [...LATER.matchAll(new RegExp(`ai_feedback_${column}_check\\s+check \\(${column} in \\(([^)]*)\\)`, 'g'))].pop();
  const m = replaced ?? MIGRATION.match(new RegExp(`${column} in \\(([^)]*)\\)`));
  if (!m) throw new Error(`no check list for ${column}`);
  return [...m[1].matchAll(/'([^']+)'/g)].map((x) => x[1]);
}

describe('ai feedback contract', () => {
  it('matches the database checks, so the app never sends a value the database refuses', () => {
    expect(checkList('feature')).toEqual([...AI_FEATURES]);
    expect(checkList('verdict')).toEqual([...AI_FEEDBACK_VERDICTS]);
    expect(checkList('reason')).toEqual([...AI_FEEDBACK_REASONS]);
  });

  it('keeps shared examples exactly as long as the privacy notice says', () => {
    expect(MIGRATION).toContain(`now() + interval '${FEEDBACK_EXAMPLE_RETENTION_DAYS} days'`);
    expect(MIGRATION).toContain(`<= ${FEEDBACK_EXAMPLE_MAX_CHARS}`);
  });

  it('accepts a plain thumbs up and a thumbs down with a reason and an example', () => {
    expect(AiFeedbackSchema.safeParse({ callId: CALL, feature: 'resume_summary', verdict: 'thumbs_up' }).success).toBe(true);
    expect(
      AiFeedbackSchema.safeParse({
        callId: CALL,
        feature: 'resume_rewrite',
        verdict: 'thumbs_down',
        itemIndex: 2,
        reason: 'made_up',
        example: { input: 'Made sales reports', output: 'Grew sales 40%' },
      }).success,
    ).toBe(true);
  });

  it('keeps reasons and examples to thumbs down', () => {
    expect(AiFeedbackSchema.safeParse({ callId: CALL, feature: 'resume_summary', verdict: 'accepted', reason: 'too_long' }).success).toBe(false);
    expect(
      AiFeedbackSchema.safeParse({ callId: CALL, feature: 'resume_summary', verdict: 'thumbs_up', example: { input: 'a', output: 'b' } }).success,
    ).toBe(false);
  });

  it('refuses unknown features, bad ids and oversized examples', () => {
    expect(AiFeedbackSchema.safeParse({ callId: CALL, feature: 'chat', verdict: 'thumbs_up' }).success).toBe(false);
    expect(AiFeedbackSchema.safeParse({ callId: 'abc', feature: 'resume_summary', verdict: 'thumbs_up' }).success).toBe(false);
    expect(
      AiFeedbackSchema.safeParse({
        callId: CALL,
        feature: 'resume_summary',
        verdict: 'thumbs_down',
        example: { input: 'x'.repeat(8001), output: '' },
      }).success,
    ).toBe(false);
  });

  it('gives each prompt a short, stable version', () => {
    expect(promptVersion('')).toBe('811c9dc5');
    expect(promptVersion('a')).toBe('e40c292c');
  });
});
