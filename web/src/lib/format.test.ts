import assert from 'node:assert/strict';
import { test } from 'node:test';
import { formatDeadline, formatExperience, formatPosted, formatSalary, wrapPoints } from './format.ts';

const pay = (salary_min: number | null, salary_max: number | null, salary_period = 'year', salary_currency = 'INR') => ({ salary_min, salary_max, salary_period, salary_currency });

test('salaries in rupees a year read in lakhs', () => {
  assert.equal(formatSalary(pay(600000, 900000)), '₹6–9 LPA');
  assert.equal(formatSalary(pay(450000, 650000)), '₹4.5–6.5 LPA');
  assert.equal(formatSalary(pay(1200000, null)), '₹12+ LPA');
  assert.equal(formatSalary(pay(null, 2500000)), 'Up to ₹25 LPA');
  assert.equal(formatSalary(pay(800000, 800000, 'unknown')), '₹8 LPA');
});

test('monthly pay and other currencies are written out in full', () => {
  assert.equal(formatSalary(pay(25000, 35000, 'month')), '₹25,000–35,000 a month');
  assert.equal(formatSalary(pay(100000, 120000, 'year', 'USD')), '$1,00,000–1,20,000 a year');
  assert.equal(formatSalary(pay(null, null)), null);
});

test('experience', () => {
  assert.equal(formatExperience(0, 0), 'Fresher');
  assert.equal(formatExperience(0, null), 'Freshers welcome');
  assert.equal(formatExperience(0, 2), '0–2 years');
  assert.equal(formatExperience(1, 1), '1 year');
  assert.equal(formatExperience(5, null), '5+ years');
  assert.equal(formatExperience(null, 3), 'Up to 3 years');
  assert.equal(formatExperience(2.5, 4), '2.5–4 years');
  assert.equal(formatExperience(null, null), null);
});

test('when a job was posted and when it closes', () => {
  const now = new Date(2027, 0, 20, 15);
  assert.equal(formatPosted(new Date(2027, 0, 20, 9).toISOString(), now), 'Today');
  assert.equal(formatPosted(new Date(2027, 0, 19, 23).toISOString(), now), 'Yesterday');
  assert.equal(formatPosted(new Date(2027, 0, 16).toISOString(), now), '4 days ago');
  assert.equal(formatPosted(new Date(2027, 0, 10).toISOString(), now), '1 week ago');
  assert.equal(formatPosted(new Date(2027, 0, 1).toISOString(), now), '2 weeks ago');
  assert.equal(formatDeadline('2027-01-20', now), 'Closes today');
  assert.equal(formatDeadline('2027-01-19', now), 'Closed');
  assert.equal(formatDeadline('2027-01-31', now), 'Apply by 31 Jan');
  assert.equal(formatDeadline(null, now), null);
});

test('long titles can wrap after a slash or an underscore, and nowhere else', () => {
  assert.deepEqual(wrapPoints('Sr. Site Reliability Engineer (Linux/Network Troubleshooting/Automation)'), [
    'Sr. Site Reliability Engineer (Linux/',
    'Network Troubleshooting/',
    'Automation)',
  ]);
  assert.deepEqual(wrapPoints('IN_RBIN_Area Sales Manager_Siliguri'), ['IN_', 'RBIN_', 'Area Sales Manager_', 'Siliguri']);
  // Already free to wrap at the space, or with nothing after it: left whole.
  assert.deepEqual(wrapPoints('Sales / Marketing'), ['Sales / Marketing']);
  assert.deepEqual(wrapPoints('CI/CD'), ['CI/', 'CD']);
  assert.deepEqual(wrapPoints('Data Analyst'), ['Data Analyst']);
  assert.deepEqual(wrapPoints('a//b__c/'), ['a//', 'b__', 'c/']);
  assert.deepEqual(wrapPoints(''), ['']);
  // Joined back, the parts are always the title.
  for (const t of ['Linux/Network Troubleshooting/Automation', 'x_/y', '/lead', '__init__']) assert.equal(wrapPoints(t).join(''), t);
});
