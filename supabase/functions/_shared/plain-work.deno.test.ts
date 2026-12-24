import { assertEquals } from 'jsr:@std/assert@1';
import { shownByWork } from './plain-work.ts';

Deno.test('a skill named after plain work is shown by doing it, in any word form', () => {
  const shown: [string, string][] = [
    ['Data Cleaning', 'Cleaned 6 years of mandi price data with pandas'],
    ['Unit Testing', 'Write unit tests in JUnit'],
    ['Cash Handling', 'Do billing on POS and handle cash up to ₹60,000 a day'],
    ['Lesson Planning', 'Planned a week of lessons for class 4'],
    ['Interview Scheduling', 'Scheduled interviews for 6 managers'],
    ['MIS Reporting', 'Sent the daily MIS report to the plant head'],
    ['Data Entry', 'Entered patient data in the register'],
    ['Sales', 'Sold 20 memberships in Navratri season'],
    ['SOP Writing', 'Wrote 4 SOPs for the packing line'],
    ['Teaching', 'Taught maths to 9 children in the evening'],
    // The same work in other words than the skill's name.
    ['Customer Service', 'Talked to 40 customers a day about broken kits'],
    ['Customer Service', 'customer se baat karke problem solve ki'],
    ['Inventory Management', 'Counted stock every Sunday and ordered what ran low'],
    ['Social Media Management', "Handled the shop's Instagram page"],
    ['Content Writing', 'Wrote 12 blogs on travel in India'],
  ];
  for (const [skill, line] of shown) assertEquals(shownByWork(skill, line), true, skill);
});

Deno.test('products, fields of study and words from different lines are not shown', () => {
  const notShown: [string, string][] = [
    ['Machine Learning', 'Learned to run the packing machine'],
    ['Google Sheets', 'Searched on Google and printed sheets'],
    ['Data Modeling', 'Trained a model on price data'],
    ['Data Warehousing', 'Entered warehouse data'],
    ['Digital Marketing', 'Sold digital watches at the market'],
    ['Data Cleaning', 'Cleaned the shop floor\nEntered sales data'],
    ['Data Cleaning', 'Cleaned the machine every day. Noted the data in a register.'],
    ['A/B Testing', 'Tested grade A and B cement'],
    ['Power BI', 'Checked power supply'],
    ['Customer Service', 'Entered customer names in a register'],
    ['Inventory Management', 'Studied the stock market'],
    ['Social Media Management', 'Learned editing from YouTube'],
    ['Social Media Marketing', 'Handled the Instagram page'],
    ['Content Writing', 'Wrote unit tests'],
    ['', 'anything'],
  ];
  for (const [skill, line] of notShown) assertEquals(shownByWork(skill, line), false, skill);
});
