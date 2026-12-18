import {
  firstWord,
  hasFirstPerson,
  hasUnsafeChars,
  isActionVerb,
  isQuantified,
  isShouting,
  isValidPhone,
  sentenceCount,
  stripCliches,
  unprovenCliches,
  weakPhrase,
} from './rules';

describe('ATS rules', () => {
  it.each(['Built', 'built', 'Led', 'Analysed', 'Analyzed', 'Optimised', 'Planned', 'Reduced', 'Leads', 'Streamlines', 'Clustered', 'Identified'])(
    '%s is an action verb',
    (w) => expect(isActionVerb(w)).toBe(true),
  );
  it.each(['Responsible', 'Was', 'Worked', 'Helped', 'The', 'I', ''])('%s is not an action verb', (w) => expect(isActionVerb(w)).toBe(false));

  it('finds the first word past bullet glyphs', () => {
    expect(firstWord('• 1) Built it')).toBe('Built');
    expect(firstWord('— led a team')).toBe('led');
  });

  it('detects numbers, %, ₹ and number words', () => {
    for (const t of ['Cut costs by 20%', 'Saved ₹2 lakh', 'Served 1,200 users', 'Doubled sign-ups', 'Rs. 5000 saved', 'Trained two interns']) {
      expect(isQuantified(t)).toBe(true);
    }
    expect(isQuantified('Built a website for the college fest')).toBe(false);
  });

  it('does not count unfilled AI placeholders as numbers', () => {
    expect(isQuantified('Cleaned sales data, cutting prep time by [X]%')).toBe(false);
    expect(isQuantified('Supported recovery of ₹[amount] in overdue dues')).toBe(false);
    expect(isQuantified('Grew sign-ups by [number] in [time period]')).toBe(false);
    expect(isQuantified('Flagged 300 accounts, saving ₹[amount]')).toBe(true);
    expect(isQuantified('Cut prep time by 40% [verify]')).toBe(true);
  });

  it('detects first person but not I/O', () => {
    expect(hasFirstPerson('I built it')).toBe(true);
    expect(hasFirstPerson('Built my portfolio')).toBe(true);
    expect(hasFirstPerson("I'm proud")).toBe(true);
    expect(hasFirstPerson('Improved disk I/O by 30%')).toBe(false);
    expect(hasFirstPerson('Built the IMDb clone')).toBe(false);
  });

  it('finds weak phrases as whole phrases', () => {
    expect(weakPhrase('Was responsible for sales')).toBe('responsible for');
    expect(weakPhrase('Worked on Excel')).toBe('worked on');
    expect(weakPhrase('Networked onsite with clients')).toBeNull();
  });

  it('only flags clichés without a number in the same sentence', () => {
    expect(unprovenCliches('Hardworking team player.')).toEqual(['hardworking', 'team player']);
    expect(unprovenCliches('Detail-oriented: 0 errors across 4,000 invoices.')).toEqual([]);
    expect(stripCliches('Team player, SQL').includes('Team player')).toBe(false);
  });

  it('counts sentences', () => {
    expect(sentenceCount('')).toBe(0);
    expect(sentenceCount('One sentence here.')).toBe(1);
    expect(sentenceCount('First one. Second one! Third? e.g. not split.')).toBe(3);
    expect(sentenceCount('Studied B.Tech at IIT. Built 3 apps.')).toBe(2);
  });

  it('flags emoji and icon symbols but allows ₹ and dashes', () => {
    expect(hasUnsafeChars('Shipped 🚀')).toBe(true);
    expect(hasUnsafeChars('★ Rated')).toBe(true);
    expect(hasUnsafeChars('✓ Done')).toBe(true);
    expect(hasUnsafeChars('Saved ₹2 lakh – fast — done © 2025')).toBe(false);
  });

  it('detects shouting paragraphs', () => {
    expect(isShouting('MANAGED THE ENTIRE SALES TEAM IN PUNE')).toBe(true);
    expect(isShouting('Built SQL and AWS ETL pipelines on GCP')).toBe(false);
    expect(isShouting('SQL AWS')).toBe(false);
  });

  it('validates Indian and international phone numbers', () => {
    for (const p of ['9876543210', '+91 98765 43210', '098765 43210', '+1 (415) 555-0100']) expect(isValidPhone(p)).toBe(true);
    for (const p of ['12345', 'call me', '', '98765-4321']) expect(isValidPhone(p)).toBe(false);
  });
});
