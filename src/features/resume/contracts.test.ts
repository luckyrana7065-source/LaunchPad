import { EMPTY_RESUME, ResumeContentSchema } from '@contracts/resume.ts';
import { JobFromScreenshotRequestSchema, ResumeAiRequestSchema } from '@contracts/ai-api.ts';
import { JOB_FIT_WEIGHTS } from '@contracts/job.ts';

describe('shared contracts', () => {
  it('accepts the empty résumé', () => {
    expect(ResumeContentSchema.parse(EMPTY_RESUME)).toEqual(EMPTY_RESUME);
  });

  it('job fit weights sum to 1', () => {
    const sum = Object.values(JOB_FIT_WEIGHTS).reduce((a, b) => a + b, 0);
    expect(sum).toBeCloseTo(1, 10);
  });

  it('rejects oversized and malformed AI requests', () => {
    expect(ResumeAiRequestSchema.safeParse({ action: 'structure', source: { kind: 'rough', text: 'too short' } }).success).toBe(false);
    expect(ResumeAiRequestSchema.safeParse({ action: 'structure', source: { kind: 'pdf', base64: 'not base64!' } }).success).toBe(false);
    expect(JobFromScreenshotRequestSchema.safeParse({ images: [] }).success).toBe(false);
    expect(
      JobFromScreenshotRequestSchema.safeParse({ images: [{ mediaType: 'image/gif', base64: 'AAAA' }] }).success,
    ).toBe(false);
    expect(
      JobFromScreenshotRequestSchema.safeParse({ images: [{ mediaType: 'image/png', base64: 'AAAA' }] }).success,
    ).toBe(true);
  });
});
