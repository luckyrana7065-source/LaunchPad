import { MAX_JOB_TEXT_CHARS } from '@contracts/ai-api';
import { checkJobText, isJobTextFull } from './job-text';

const POST = 'Data Analyst at Acme, Pune. 0-2 years. Must know SQL and Excel. Apply by 30 December with your résumé.';

describe('checkJobText', () => {
  it('accepts a post, with or without a link in it', () => {
    expect(checkJobText(POST)).toBe('ok');
    expect(checkJobText(`  ${POST}\nhttps://jobs.example.com/apply/123  `)).toBe('ok');
  });
  it('tells a link on its own from text that is too short', () => {
    expect(checkJobText('https://www.linkedin.com/jobs/view/4012345678')).toBe('link');
    expect(checkJobText(`Check this out! https://www.linkedin.com/jobs/view/4012345678/?${'utm=abc&'.repeat(20)}`)).toBe('link');
    expect(checkJobText('Data Analyst, Pune')).toBe('short');
    expect(checkJobText(' \n ')).toBe('empty');
  });
  it('knows when the box is full', () => {
    expect(isJobTextFull('a'.repeat(MAX_JOB_TEXT_CHARS))).toBe(true);
    expect(isJobTextFull(POST)).toBe(false);
  });
});
