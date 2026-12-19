// Jest test (server project). The reference lets `deno check` type the globals too.
/// <reference types="npm:@types/jest@30" />
import { readFileSync } from 'node:fs';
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
const MIGRATION = readFileSync(join(__dirname, '../../../migrations/20261224000001_ai_feedback.sql'), 'utf8');

/** The quoted words inside the `check (<column> in (...))` of the feedback table. */
function checkList(column: string): string[] {
  const m = MIGRATION.match(new RegExp(`${column} in \\(([^)]*)\\)`));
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
