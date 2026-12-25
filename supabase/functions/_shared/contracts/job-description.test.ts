// Jest test (server project). The reference lets `deno check` type the globals too.
/// <reference types="npm:@types/jest@30" />
import { describeJob, descInline, descPreview, type DescBlock } from './job-description.ts';

const POST = `About the role
You will work with product and business teams to turn data into decisions.

What you'll do
- Build dashboards used by 40+ stores
- Write SQL to answer business questions
• Present findings to leadership

Location: Pune
Experience: 2-4 years
CTC: ₹6–9 LPA

KEY SKILLS
1. SQL
2. Power BI

Note: Immediate joiners preferred.
Apply at https://careers.example.com/jobs/1 or write to hiring@example.com.`;

const kinds = (blocks: DescBlock[]) => blocks.map((b) => b.kind);

describe('describeJob', () => {
  const blocks = describeJob(POST);

  it('reads headings, paragraphs, lists, facts and notes in order', () => {
    expect(kinds(blocks)).toEqual(['heading', 'paragraph', 'heading', 'bullets', 'facts', 'heading', 'steps', 'note', 'paragraph']);
  });

  it('finds headings by name, by a colon, in capitals, or before a list, and calms capitals', () => {
    const headings = blocks.filter((b) => b.kind === 'heading').map((b) => (b as { text: string }).text);
    expect(headings).toEqual(['About the role', 'What you’ll do'.replace('’', "'"), 'Key skills']);
    expect(describeJob('Perks:\nFree lunch')[0]).toEqual({ kind: 'heading', text: 'Perks' });
    expect(describeJob('Your day\n- Calls\n- Reports')[0]).toEqual({ kind: 'heading', text: 'Your day' });
    expect(describeJob('## Benefits\nHealth cover')[0]).toEqual({ kind: 'heading', text: 'Benefits' });
    expect(describeJob('**Who we want**\nAnalysts')[0]).toEqual({ kind: 'heading', text: 'Who we want' });
  });

  it('keeps sentences, facts and acronyms out of headings', () => {
    expect(describeJob('Location: Pune')[0]!.kind).toBe('facts');
    expect(describeJob('We hire fast, and pay well.')[0]!.kind).toBe('paragraph');
    expect(describeJob('SQL\nYou will query data.')[0]!.kind).toBe('paragraph');
    expect(describeJob('https://example.com/jobs')[0]!.kind).toBe('paragraph');
  });

  it('joins list items across bullet styles and keeps numbered steps with their start', () => {
    const bullets = blocks.find((b) => b.kind === 'bullets') as Extract<DescBlock, { kind: 'bullets' }>;
    expect(bullets.items).toHaveLength(3);
    const steps = blocks.find((b) => b.kind === 'steps') as Extract<DescBlock, { kind: 'steps' }>;
    expect(steps.start).toBe(1);
    expect(steps.items.map((i) => i.map((s) => s.text).join(''))).toEqual(['SQL', 'Power BI']);
  });

  it('gives facts a label and bolds the figures in them', () => {
    const facts = blocks.find((b) => b.kind === 'facts') as Extract<DescBlock, { kind: 'facts' }>;
    expect(facts.items.map((f) => f.label)).toEqual(['Location', 'Experience', 'CTC']);
    expect(facts.items[1]!.value).toEqual([{ text: '2-4 years', style: 'bold' }]);
    expect(facts.items[2]!.value).toEqual([{ text: '₹6–9 LPA', style: 'bold' }]);
  });

  it('reads notes and small print as notes', () => {
    expect(describeJob('(Immediate joiners preferred)')[0]!.kind).toBe('note');
    expect(describeJob('*Only for freshers')[0]).toEqual({ kind: 'note', spans: [{ text: 'Only for freshers' }] });
    expect(describeJob('Please note: shifts rotate')[0]!.kind).toBe('note');
  });

  it('reads lines one after another under a heading as a list', () => {
    const post = 'Responsibilities\nDesign and validate agents\nAdvise senior stakeholders\n\nRequirements\nProven track record as an engineer';
    expect(kinds(describeJob(post))).toEqual(['heading', 'bullets', 'heading', 'paragraph']);
    expect((describeJob(post)[1] as Extract<DescBlock, { kind: 'bullets' }>).items).toHaveLength(2);
    // Not under a heading, or not item-like: a paragraph keeps its lines.
    expect(kinds(describeJob('First line here\nSecond line here'))).toEqual(['paragraph']);
    expect(kinds(describeJob('About the role\nWe build tools\nand sell them'))).toEqual(['heading', 'paragraph']);
  });

  it('drops a first line that only repeats the title', () => {
    expect(kinds(describeJob('Solutions Architect (AI Native SDLC)\n\nWe build things.', 'Solutions Architect (AI Native SDLC)'))).toEqual(['paragraph']);
    expect(describeJob('Data Analyst\n\nWe build things.', 'Data Engineer')).toHaveLength(2);
    expect(kinds(describeJob('Custom Software Engineer\nDegree or equivalent', 'Custom Software Engineer'))).toEqual(['paragraph']);
  });

  it('leaves out placeholder facts and placeholder parts of a value', () => {
    const blocks = describeJob('Salary: unavailable unavailable per unavailable\nGood to have skills: NA\nLocation: Bengaluru, unavailable, India\nQualifications: - B.Tech');
    const facts = blocks[0] as Extract<DescBlock, { kind: 'facts' }>;
    expect(facts.items.map((f) => [f.label, f.value.map((v) => v.text).join('')])).toEqual([
      ['Location', 'Bengaluru, India'],
      ['Qualifications', 'B.Tech'],
    ]);
  });

  it('bolds the label that opens a list item', () => {
    const bullets = describeJob('- Must To Have Skills: Proficiency in SQL')[0] as Extract<DescBlock, { kind: 'bullets' }>;
    expect(bullets.items[0]).toEqual([{ text: 'Must To Have Skills: ', style: 'bold' }, { text: 'Proficiency in SQL' }]);
  });

  it('keeps long lines that open with a section word out of headings, and finds short titled ones', () => {
    expect(describeJob('Qualifications in frameworks such as Spring and Hibernate')[0]!.kind).toBe('paragraph');
    const notice = 'Important Notice\nWe have been alerted to fraudulent messages asking job seekers to pay fees.';
    expect(describeJob(notice)[0]).toEqual({ kind: 'heading', text: 'Important Notice' });
    expect(describeJob('Custom Software Engineer\nDegree or equivalent')[0]!.kind).toBe('paragraph');
  });

  it('is empty for no text, and never keeps an empty paragraph', () => {
    expect(describeJob(null)).toEqual([]);
    expect(describeJob('\n\n  \n')).toEqual([]);
    expect(describeJob('One\n\n\nTwo')).toEqual([
      { kind: 'paragraph', lines: [[{ text: 'One' }]] },
      { kind: 'paragraph', lines: [[{ text: 'Two' }]] },
    ]);
  });
});

describe('descInline', () => {
  it('reads bold, italic, links and email addresses', () => {
    expect(descInline('A **must**, _ideally_ *soon*: see www.example.com/a, or mail hr@example.com.')).toEqual([
      { text: 'A ' },
      { text: 'must', style: 'bold' },
      { text: ', ' },
      { text: 'ideally', style: 'italic' },
      { text: ' ' },
      { text: 'soon', style: 'italic' },
      { text: ': see ' },
      { text: 'www.example.com/a', style: 'link', href: 'https://www.example.com/a' },
      { text: ', or mail ' },
      { text: 'hr@example.com', style: 'link', href: 'mailto:hr@example.com' },
      { text: '.' },
    ]);
  });

  it('bolds experience and pay, and leaves other numbers and look-alikes alone', () => {
    const bold = (s: string) => descInline(s).filter((x) => x.style === 'bold').map((x) => x.text);
    expect(bold('Needs 3+ yrs in SQL and pays INR 25,000/month')).toEqual(['3+ yrs', 'INR 25,000/month']);
    expect(bold('Offer: 6 to 9 LPA for 0-1 year')).toEqual(['6 to 9 LPA', '0-1 year']);
    expect(bold('Minimum 0-2 year(s) of experience')).toEqual(['0-2 year(s)']);
    expect(bold('Pairs 5 people across 40 stores, 2 * 3 = 6, snake_case_name')).toEqual([]);
    expect(descInline('snake_case_name and 2 * 3')).toEqual([{ text: 'snake_case_name and 2 * 3' }]);
  });

  it('drops a stray marker from a clipped line', () => {
    expect(descInline('Strong **SQL')).toEqual([{ text: 'Strong SQL' }]);
  });
});

describe('descPreview', () => {
  const blocks = describeJob(POST);

  it('keeps a short post whole', () => {
    expect(descPreview(blocks, 100)).toEqual({ blocks, more: false });
  });

  it('cuts a long post between list items and never ends on a heading', () => {
    const { blocks: shown, more } = descPreview(blocks, 5);
    expect(more).toBe(true);
    expect(shown.at(-1)!.kind).not.toBe('heading');
    const bullets = shown.find((b) => b.kind === 'bullets') as Extract<DescBlock, { kind: 'bullets' }> | undefined;
    if (bullets) expect(bullets.items.length).toBeLessThan(3);
  });
});
