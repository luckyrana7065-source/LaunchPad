import { z } from 'zod';
import { DATE_SCHEMA_PATTERN, EMPTY_RESUME, isResumeDate, ResumeContentSchema } from '@contracts/resume.ts';
import { JobFromScreenshotRequestSchema, ResumeAiRequestSchema } from '@contracts/ai-api.ts';
import { JOB_FIT_WEIGHTS } from '@contracts/job.ts';

describe('shared contracts', () => {
  it('accepts the empty résumé', () => {
    expect(ResumeContentSchema.parse(EMPTY_RESUME)).toEqual(EMPTY_RESUME);
  });

  it('accepts year-only and month dates', () => {
    const r = {
      ...EMPTY_RESUME,
      experience: [{ title: 'Intern', company: 'Acme', location: '', startDate: '2022', endDate: '2024-06', bullets: [] }],
      education: [{ institution: 'IGNOU', degree: 'BCA', field: '', startDate: '2022', endDate: '2025', score: '' }],
      certifications: [{ name: 'Tally', issuer: '', date: '2024' }],
    };
    expect(ResumeContentSchema.safeParse(r).success).toBe(true);
  });

  it('tells the AI the date pattern without rejecting odd dates', () => {
    const json = JSON.stringify(z.toJSONSchema(ResumeContentSchema, { reused: 'ref' }));
    expect(json).toContain(JSON.stringify(DATE_SCHEMA_PATTERN));
    expect(json).toContain('never invent a month');
    const re = new RegExp(DATE_SCHEMA_PATTERN);
    for (const ok of ['', '2024', '2024-03']) expect(re.test(ok)).toBe(true);
    for (const bad of ['June 2024', '24', '2024-3', '2024-03-01']) expect(re.test(bad)).toBe(false);
    // The schema itself stays lenient, so one bad date never sinks a whole résumé.
    const odd = { ...EMPTY_RESUME, certifications: [{ name: 'X', issuer: '', date: 'June 2024' }] };
    expect(ResumeContentSchema.safeParse(odd).success).toBe(true);
  });

  it('recognises stored dates', () => {
    for (const ok of ['2024', '2024-01', '2024-12']) expect(isResumeDate(ok)).toBe(true);
    for (const bad of ['', '2024-00', '2024-13', '2024-1', '24', 'Mar 2024', null, undefined]) expect(isResumeDate(bad)).toBe(false);
  });

  it('job fit weights sum to 1', () => {
    const sum = Object.values(JOB_FIT_WEIGHTS).reduce((a, b) => a + b, 0);
    expect(sum).toBeCloseTo(1, 10);
  });

  it('rejects oversized and malformed AI requests', () => {
    expect(ResumeAiRequestSchema.safeParse({ action: 'structure', source: { kind: 'rough', text: 'too short' } }).success).toBe(false);
    expect(ResumeAiRequestSchema.safeParse({ action: 'structure', source: { kind: 'pdf', base64: 'not base64!' } }).success).toBe(false);
    expect(JobFromScreenshotRequestSchema.safeParse({ images: [] }).success).toBe(false);
    expect(JobFromScreenshotRequestSchema.safeParse({ text: 'We are hiring. '.repeat(10) }).success).toBe(true);
    expect(JobFromScreenshotRequestSchema.safeParse({ text: 'https://jobs.example.com/1' }).success).toBe(false);
    expect(
      JobFromScreenshotRequestSchema.safeParse({ images: [{ mediaType: 'image/gif', base64: 'AAAA' }] }).success,
    ).toBe(false);
    expect(
      JobFromScreenshotRequestSchema.safeParse({ images: [{ mediaType: 'image/png', base64: 'AAAA' }] }).success,
    ).toBe(true);
  });
});
