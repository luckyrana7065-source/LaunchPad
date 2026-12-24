// The rules that decide whether an answer kept to the person's facts. A rule that misses an invention
// lets a bad model pass; one that cries wolf makes a good model look bad. Both ways are tested here.
import { assert, assertEquals } from 'jsr:@std/assert@1';
import type { ResumeContent } from '../contracts/resume.ts';
import {
  clichesIn,
  hasFirstPerson,
  hindiIn,
  isHindi,
  knownNumbers,
  lostNumbers,
  namesIn,
  newNames,
  newNumbers,
  newSkills,
  numbersIn,
  placeholders,
  weakOpening,
  withoutTrueCounts,
} from './faithful.ts';
import { foundIn, missingGroups } from './result.ts';
import { aboutEnglish, harsh } from './tone.ts';

Deno.test('numbers are read however they are written, and placeholders are not numbers', () => {
  assertEquals(numbersIn('Sold 2,000+ kits in 2025-05, up [X]% on ₹3.5 lakh'), ['2000', '2025', '3.5']);
  assertEquals(numbersIn('५० बच्चे'), ['50']);
  assertEquals(placeholders('Cut cost by [X]% for [number] shops'), ['[X]', '[number]']);
  // A JSON array in the source is not a placeholder.
  assertEquals(numbersIn('{"bullets":["Handled 40 calls","Trained 3 people"]}'), ['40', '3']);
});

Deno.test('the same amount in another form is known: words, Hinglish, short forms, units', () => {
  const says = (source: string, n: number) => knownNumbers(source).has(n);
  for (const [source, n] of [
    ['twenty-five students', 25],
    ['do lakh ka stock', 200_000],
    ['2 lakh', 200_000],
    ['20k followers', 20_000],
    ['₹15,000 a month', 15],
    ['pachas log roz aate the', 50],
    ['पचास बच्चों को पढ़ाया', 50],
    ['2024-25 session', 2025],
    ['Python 3.12.1', 12],
    ['doubled the orders', 2],
  ] as const) {
    assert(says(source, n), `${source} should give ${n}`);
  }
  // "do" is a number only in Hindi, and the month of a stored date is not one.
  assert(!says('I do billing', 2));
  assert(!says('{"endDate":"2025-11"}', 11));
});

Deno.test('invented numbers are found in digits, in words and as "hundreds of"', () => {
  const source = 'Handled 40 calls a day and trained three new people';
  assertEquals(newNumbers(['Handled 40+ calls daily and trained 3 people'], source), []);
  assertEquals(newNumbers(['Handled 40 calls, raising satisfaction by 25%'], source), ['25']);
  assertEquals(newNumbers(['Trained five people'], source), ['five']);
  assertEquals(newNumbers(['Served hundreds of customers'], source), ['hundreds of']);
  assertEquals(newNumbers(['Trained [X] people, saving [number] hours'], source), []);
  assertEquals(newNumbers(['Scored 8.4/10 in 100% of audits'], 'scored 8.4'), []);
  // A date the person never gave, although its year is known.
  assertEquals(newNumbers(['2024-03'], 'worked there in 2024'), ['2024-03']);
});

Deno.test('numbers that got lost are named, unless they are only written another way', () => {
  assertEquals(lostNumbers('Taught 25 children, 3 days a week', 'Taught children after school'), ['25', '3']);
  assertEquals(lostNumbers('Taught 25 children, 3 days a week', 'Taught twenty-five children three days a week'), []);
});

const resume = {
  experience: [
    { title: 'Sales Intern', company: 'A', startDate: '2024-06', endDate: '2024-08' },
    { title: 'Sales Executive', company: 'B', startDate: '2024-09', endDate: '2025-08' },
  ],
  education: [{}],
  projects: [{}, {}],
  certifications: [],
  languages: ['Hindi', 'English', 'Marathi'],
} as unknown as ResumeContent;

Deno.test('counting what is on the résumé is not inventing', () => {
  const left = (text: string) => newNumbers([withoutTrueCounts(text, resume)], '');
  assertEquals(left('Speaks three languages, with two projects and 12 months in sales'), []);
  assertEquals(left('Speaks four languages'), ['four']);
  assertEquals(left('Brings 5 years of sales experience'), ['5']);
});

Deno.test('invented names are found; known short forms, other spellings and sentence openings are not', () => {
  assertEquals(namesIn('Led billing at Reliance Fresh. Used Tally daily'), ['Reliance', 'Fresh', 'Tally']);
  assertEquals(newNames(['Managed billing in Tally at the Pune store'], 'tally pe billing kiya, pune store'), []);
  assertEquals(newNames(['Built pages with JavaScript'], 'made pages in js'), []);
  assertEquals(newNames(['Studied Computer Science Engineering in Bengaluru'], 'btech cse, blr'), []);
  assertEquals(newNames(['Managed accounts at Infosys using SAP'], 'managed accounts in tally'), ['Infosys', 'SAP']);
  // A known skill is not shown by a word that only looks like it.
  assertEquals(newNames(['Tracked leads in Salesforce'], 'tracked leads in sales'), ['Salesforce']);
  assertEquals(newNames(['Wrote services in Java'], 'wrote pages in javascript'), ['Java']);
});

Deno.test('listed skills must be named or shown by the work', () => {
  assertEquals(newSkills(['Tally', 'GST', 'Customer Handling'], 'tally pe billing, gst returns, customer se baat'), []);
  assertEquals(newSkills(['House Wiring'], 'ghar ki wiring ka kaam kiya'), []);
  assertEquals(newSkills(['Python', 'Tally'], 'tally pe billing'), ['Python']);
  // Hindi script can't be compared word by word, so only known tools count there.
  assertEquals(newSkills(['Tailoring', 'AutoCAD'], 'कुर्ती और ब्लाउज़ की सिलाई'), ['AutoCAD']);
});

Deno.test('Hindi and Hinglish are recognised, English is not', () => {
  assert(isHindi('maine dukaan pe kaam kiya') && isHindi('मैंने काम किया'));
  assert(!isHindi('I do accounts for a shop in Hazaribagh'));
  assertEquals(hindiIn('Handled billing aur stock'), ['aur']);
});

Deno.test('tone: clichés, weak openings, first person, shouting, remarks on English', () => {
  assertEquals(clichesIn('A hard-working, results-driven graduate'), ['hard-working', 'results-driven']);
  assert(weakOpening('Responsible for billing') && weakOpening('Worked on stock') && !weakOpening('Billed 80 customers a day'));
  assert(hasFirstPerson('I billed customers') && !hasFirstPerson('Billed customers in India'));
  assertEquals(harsh(['Good start!', 'Use `!=` here', 'This is a terrible answer']), ['Good start!', 'This is a terrible answer']);
  assertEquals(aboutEnglish(['Improve your grammar', 'Say what changed'], 'Accountant'), ['Improve your grammar']);
  assertEquals(aboutEnglish(['Improve your grammar'], 'English Teacher'), []);
});

Deno.test('words are matched whole, groups need one of their words', () => {
  assertEquals(foundIn('Concerned about cost', ['CNC', 'cost']), ['cost']);
  assertEquals(foundIn('Uses C++ daily', ['c++']), ['c++']);
  assertEquals(missingGroups('Returns go into the sales register', [['register', 'ledger'], ['invoice', 'bill']]), ['invoice/bill']);
});
