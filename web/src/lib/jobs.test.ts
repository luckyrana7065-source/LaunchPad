import assert from 'node:assert/strict';
import { test } from 'node:test';
import { jobPostingJsonLd, jsonLdScript, toPublicJob, toPublicJobs } from './jobs.ts';

const row = {
  id: '0b7c3c1e-1111-4222-8333-444455556666',
  title: 'Data Analyst',
  company_name: 'Acme Analytics',
  location: 'Pune',
  work_mode: 'hybrid',
  employment_type: 'full_time',
  required_skills: ['SQL', 'Power BI'],
  preferred_skills: ['Python'],
  experience_min: '1.0',
  experience_max: '3.0',
  education: null,
  salary_min: '600000.00',
  salary_max: '900000.00',
  salary_currency: 'INR',
  salary_period: 'year',
  description_text: 'Build dashboards.\n\nWork with <sales>.',
  apply_url: 'https://acme.example/careers/42',
  deadline: '2027-02-28',
  created_at: '2027-01-10T08:00:00Z',
  company_domain: 'acme.example',
};

test('rows from the database become jobs; numbers arrive as strings', () => {
  const job = toPublicJob(row)!;
  assert.equal(job.salary_min, 600000);
  assert.equal(job.experience_min, 1);
  assert.deepEqual(job.required_skills, ['SQL', 'Power BI']);
  assert.equal(toPublicJob({ id: 'x' }), null);
  assert.equal(toPublicJob({ ...row, apply_url: 'http://acme.example' })!.apply_url, null);
  assert.equal(toPublicJobs([row, null, 'x']).length, 1);
});

test('JobPosting markup has what Google needs, and only what the post says', () => {
  const ld = jobPostingJsonLd(toPublicJob(row)!, 'https://naukriswitch.com');
  assert.equal(ld['@type'], 'JobPosting');
  assert.equal(ld.datePosted, '2027-01-10');
  assert.equal(ld.validThrough, '2027-02-28T23:59:59+05:30');
  assert.equal(ld.employmentType, 'FULL_TIME');
  assert.deepEqual(ld.hiringOrganization, { '@type': 'Organization', name: 'Acme Analytics', sameAs: 'https://acme.example' });
  assert.equal((ld.jobLocation as { address: { addressLocality: string } }).address.addressLocality, 'Pune');
  assert.deepEqual((ld.baseSalary as { value: unknown }).value, { '@type': 'QuantitativeValue', unitText: 'YEAR', minValue: 600000, maxValue: 900000 });
  assert.equal(ld.description, '<p>Build dashboards.</p><p>Work with &lt;sales&gt;.</p>');
  assert.equal(ld.url, 'https://naukriswitch.com/jobs/view/?id=0b7c3c1e-1111-4222-8333-444455556666');

  const bare = jobPostingJsonLd(toPublicJob({ ...row, salary_min: null, salary_max: null, location: null, deadline: null, work_mode: 'remote' })!, 'https://x');
  assert.equal(bare.baseSalary, undefined);
  assert.equal(bare.jobLocation, undefined);
  assert.equal(bare.validThrough, undefined);
  assert.equal(bare.jobLocationType, 'TELECOMMUTE');
});

test('text in a post cannot close the script tag it sits in', () => {
  assert.equal(jsonLdScript({ t: '</script><script>alert(1)</script>' }).includes('</script>'), false);
});
