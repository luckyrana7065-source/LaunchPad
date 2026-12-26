import { assertEquals } from 'jsr:@std/assert@1';
import { companyFromUrl } from './company.ts';

Deno.test('names the company from its own careers link', () => {
  assertEquals(companyFromUrl('https://careers.epam.com/en/vacancy/1'), 'Epam');
  assertEquals(companyFromUrl('https://www.google.com/about/careers/applications/jobs/results/1'), 'Google');
  assertEquals(companyFromUrl('https://atoz.amazon.work/jobs/1'), 'Amazon');
  assertEquals(companyFromUrl('https://www.accenture.com/in-en/careers/jobdetails?id=1'), 'Accenture');
  assertEquals(companyFromUrl('https://careers.tcs.co.in/job/1'), 'TCS');
  assertEquals(companyFromUrl('https://careers.tata-steel.com/1'), 'Tata Steel');
});

Deno.test('a job board is not the company', () => {
  assertEquals(companyFromUrl('https://jobs.lever.co/acme/1'), null);
  assertEquals(companyFromUrl('https://boards.greenhouse.io/acme/jobs/1'), null);
  assertEquals(companyFromUrl('https://acme.wd5.myworkdayjobs.com/en-US/1'), null);
  assertEquals(companyFromUrl('https://www.linkedin.com/jobs/view/1'), null);
  assertEquals(companyFromUrl('not a link'), null);
});
