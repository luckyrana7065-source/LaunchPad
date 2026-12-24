// Pages for reading test cases and answers in a browser. One file each, nothing loaded from anywhere,
// and everything a model or a test case wrote is shown as plain text.
import { EMPTY_RESUME } from '../../_shared/contracts/resume.ts';
import { resumeToPlainText } from '../../_shared/contracts/resume-text.ts';
import { hashOf } from './hash.ts';
import type { Graded, Kind } from './score.ts';

export const esc = (s: string): string => s.replace(/[&<>"']/g, (c) => `&#${c.charCodeAt(0)};`);
/** Data for a script on the page: it can't close the script tag. */
const inScript = (data: unknown): string => JSON.stringify(data).replaceAll('<', '\\u003c');

const STYLE = `
:root { color-scheme: light dark; --bg: #fafaf9; --card: #fff; --ink: #1c1917; --soft: #57534e; --line: #e7e5e4; --accent: #4f46e5;
  --right: #15803d; --form: #a16207; --facts: #b91c1c; --none: #b91c1c; --not_run: #57534e; }
@media (prefers-color-scheme: dark) { :root { --bg: #141210; --card: #1e1b19; --ink: #f5f5f4; --soft: #a8a29e; --line: #35312e; --accent: #a5b4fc;
  --right: #4ade80; --form: #facc15; --facts: #f87171; --none: #f87171; --not_run: #a8a29e; } }
* { box-sizing: border-box; }
body { margin: 0; background: var(--bg); color: var(--ink); font: 16px/1.55 system-ui, sans-serif; }
main { max-width: 1040px; margin: 0 auto; padding: 32px 20px 96px; }
h1 { font-size: 28px; line-height: 1.2; margin: 0 0 8px; } h2 { font-size: 20px; margin: 40px 0 4px; } h3 { font-size: 14px; margin: 16px 0 4px; color: var(--soft); font-weight: 600; }
p { margin: 0 0 12px; max-width: 70ch; } .soft { color: var(--soft); }
nav { display: flex; flex-wrap: wrap; gap: 8px 16px; margin: 16px 0; } a { color: var(--accent); }
details { background: var(--card); border: 1px solid var(--line); border-radius: 12px; margin: 8px 0; }
summary { cursor: pointer; padding: 12px 16px; } summary code { font-size: 13px; color: var(--soft); }
details > div { padding: 0 16px 16px; } details p { max-width: none; }
pre { white-space: pre-wrap; overflow-wrap: anywhere; font: 14px/1.5 ui-monospace, monospace; margin: 0; padding: 12px; border: 1px solid var(--line); border-radius: 8px; background: var(--bg); }
.two { display: grid; gap: 0 16px; grid-template-columns: repeat(auto-fit, minmax(min(100%, 380px), 1fr)); } .two > * { min-width: 0; }
ul { margin: 0 0 12px; padding-left: 20px; } .bad { color: var(--facts); }
.tag { display: inline-block; min-width: 92px; font-size: 13px; font-weight: 600; } ${(['right', 'form', 'facts', 'none', 'not_run'] as const).map((k) => `.tag.${k} { color: var(--${k}); }`).join(' ')}
button { font: inherit; padding: 10px 16px; min-height: 44px; border-radius: 10px; border: 1px solid var(--line); background: var(--card); color: var(--ink); cursor: pointer; }
button:hover, button:focus-visible { border-color: var(--accent); } button[aria-pressed="true"] { border-color: var(--accent); box-shadow: inset 0 0 0 1px var(--accent); font-weight: 600; }
.bar { display: flex; flex-wrap: wrap; gap: 8px; margin: 12px 0; } .bar .gap { flex: 1; }
.sticky { position: sticky; bottom: 0; background: var(--bg); border-top: 1px solid var(--line); padding: 12px 0; }
`;

const page = (title: string, body: string): string =>
  `<!doctype html>
<html lang="en">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>${esc(title)}</title>
<style>${STYLE}</style>
</head>
<body><main>
${body}
</main></body>
</html>
`;

const block = (title: string, text: string) => `<div><h3>${esc(title)}</h3><pre>${esc(text)}</pre></div>`;

const TITLES: Record<string, string> = { file: 'IN THE FILE', resume: 'RÉSUMÉ', resume_notes: 'RÉSUMÉ NOTES' };

/** What the person gave, for a person: without the tags, the JSON and the closing line that are there for the model. */
export function plainly(given: string): string {
  const parts = [...given.matchAll(/^<(\w+)>\n([\s\S]*?)\n<\/\1>$/gm)];
  if (!parts.length) return given;
  return parts.map(([, tag, text]) => `${TITLES[tag] ?? tag.replaceAll('_', ' ').toUpperCase()}\n${tag === 'resume' && text.startsWith('{') ? resumeOf(text) : text}`).join('\n\n');
}

const resumeOf = (json: string): string => resumeToPlainText({ ...EMPTY_RESUME, ...JSON.parse(json) }).trim();

export type CaseView = {
  id: string;
  description: string;
  given: string;
  /** A right answer, in words; left out when it is only right in shape. */
  good: string | null;
  /** What the checks look at. */
  checks: string[];
};
export type SuiteView = { feature: string; title: string; goal: string; cases: CaseView[] };

/** Every test case, for someone who wants to know what is tested. */
export function casesPage(suites: readonly SuiteView[]): string {
  const total = suites.reduce((n, s) => n + s.cases.length, 0);
  return page(
    'LaunchPad: what the AI is tested on',
    `<h1>What the AI is tested on</h1>
<p>${total} cases for the ${suites.length} things the app's AI does. The people and the jobs are made up, also where a well-known company is named. Each case shows what the person gave, a right answer, and what is checked.</p>
<p class="soft">Something unlike the people who will use the app, or a right answer you disagree with? Note the name of the case, and it can be changed.</p>
<nav>${suites.map((s) => `<a href="#${esc(s.feature)}">${esc(s.title)} (${s.cases.length})</a>`).join('')}</nav>
${suites
  .map(
    (s) => `<section id="${esc(s.feature)}"><h2>${esc(s.title)}</h2><p class="soft">${esc(s.goal)}</p>
${s.cases
  .map(
    (c) => `<details><summary>${esc(c.description)} <code>${esc(c.id)}</code></summary><div>
<div class="two">${block('What the person gave', plainly(c.given))}${c.good === null ? '' : block('A right answer', c.good)}</div>
<h3>What is checked</h3><p class="soft">${c.checks.map(esc).join(' · ')}</p>
</div></details>`,
  )
  .join('\n')}</section>`,
  )
  .join('\n')}`,
  );
}

const TAG: Record<Kind, string> = { right: 'Right', form: 'Form', facts: 'Facts', none: 'No answer', not_run: 'Not run' };
export type AnswerView = Pick<Graded, 'id' | 'n' | 'kind' | 'problems'> & { description: string; given: string; answer: string };

/** Every answer of a run, the wrong ones first. */
export function answersPage(title: string, setUp: string, answers: readonly AnswerView[]): string {
  const order: Kind[] = ['facts', 'none', 'form', 'right', 'not_run'];
  const sorted = [...answers].sort((a, b) => order.indexOf(a.kind) - order.indexOf(b.kind));
  const count = (k: Kind) => answers.filter((a) => a.kind === k).length;
  return page(
    `${title}: answers`,
    `<h1>${esc(title)}</h1>
<p>${esc(setUp)}. ${order.filter(count).map((k) => `<span class="tag ${k}">${TAG[k]}: ${count(k)}</span>`).join(' ')}</p>
<p class="soft">“Facts” would hurt the person: something invented, a wrong verdict, an instruction from the text obeyed. “Form” is length, tone or layout.</p>
${sorted
  .map(
    (a) => `<details${a.kind === 'facts' ? ' open' : ''}><summary><span class="tag ${a.kind}">${TAG[a.kind]}</span> ${esc(a.description)} <code>${esc(a.id)}${a.n > 1 ? ` (${a.n})` : ''}</code></summary><div>
${a.problems.length ? `<ul>${a.problems.map((p) => `<li${p.serious ? ' class="bad"' : ''}>${esc(p.text)}</li>`).join('')}</ul>` : ''}
<div class="two">${block('What the person gave', plainly(a.given))}${a.answer ? block('What the AI answered', a.answer) : ''}</div>
</div></details>`,
  )
  .join('\n')}`,
  );
}

export type PairView = {
  id: string;
  description: string;
  given: string;
  first: string;
  second: string;
  firstIsNew: boolean;
  reader: 'new' | 'now' | 'same' | 'neither';
  readerWhy: string;
};

/** Pairs to read without knowing which is which. The names appear only after the last one, or when asked for. */
export function pairsPage(title: string, names: { now: string; next: string }, pairs: readonly PairView[]): string {
  return page(
    `${title}: which answer is better?`,
    `<h1>Which answer is better?</h1>
<p>${esc(title)}, ${pairs.length} cases. Two set-ups answered each one. Read both and choose, without knowing which is which. At the end you see what you chose, and how often the AI reader chose the same.</p>
<div id="app"></div>
<noscript><p>This page needs JavaScript.</p></noscript>
<script type="application/json" id="data">${inScript({ mark: hashOf(JSON.stringify([names, pairs])).toString(36), names, pairs: pairs.map((p) => ({ ...p, given: plainly(p.given) })) })}</script>
<script>
${PAIRS_SCRIPT}
</script>`,
  );
}

const PAIRS_SCRIPT = `
const { mark, names, pairs } = JSON.parse(document.getElementById('data').textContent);
const app = document.getElementById('app');
// One letter for each pair. They are kept in the page's address, which a reload can't lose, and in the
// browser for when the page is opened again. Another run has another mark, so its choices stay apart.
const CHOICES = [['1', 'Answer 1 is better'], ['2', 'Answer 2 is better'], ['=', 'Equally good'], ['x', 'Both are bad']];
const NONE = '-';
const key = 'launchpad-pairs:' + mark;
const [itsMark, inAddress] = decodeURIComponent(location.hash.slice(1)).split('.');
let kept = itsMark === mark ? inAddress : '';
if (!kept) try { kept = localStorage.getItem(key) || ''; } catch { /* a page opened from a file may not have any */ }
let chosen = pairs.map((_, i) => (CHOICES.some(([c]) => c === kept[i]) ? kept[i] : NONE));
const keep = () => {
  location.replace('#' + mark + '.' + chosen.join(''));
  try { localStorage.setItem(key, chosen.join('')); } catch { /* the address has them */ }
};
const nextOpen = () => (chosen.includes(NONE) ? chosen.indexOf(NONE) : pairs.length);
let at = nextOpen();

const el = (tag, props = {}, ...children) => {
  const node = Object.assign(document.createElement(tag), props);
  node.append(...children);
  return node;
};
const button = (label, onclick, props = {}) => el('button', { type: 'button', textContent: label, onclick, ...props });
const block = (title, text) => el('div', {}, el('h3', { textContent: title }), el('pre', { textContent: text }));
const go = (i) => { at = Math.min(Math.max(i, 0), pairs.length); draw(); scrollTo(0, 0); };
const sideOf = (i) => {
  const c = chosen[i];
  if (c === '=' || c === 'x') return c === '=' ? 'same' : 'neither';
  return c === NONE ? null : (c === '1') === pairs[i].firstIsNew ? 'new' : 'now';
};
const nameOf = (side) => ({ new: names.next, now: names.now, same: 'equally good', neither: 'both bad' })[side] || 'not chosen';

function draw() {
  if (at === pairs.length) return result();
  const p = pairs[at];
  const choices = CHOICES.map(([c, label]) => {
    const b = button(label, () => { chosen[at] = c; keep(); go(at + 1); });
    b.setAttribute('aria-pressed', String(chosen[at] === c));
    return b;
  });
  app.replaceChildren(
    el('h2', { textContent: (at + 1) + ' of ' + pairs.length + ': ' + p.description }),
    block('What the person gave', p.given),
    el('div', { className: 'two' }, block('Answer 1', p.first), block('Answer 2', p.second)),
    el('div', { className: 'sticky' },
      el('div', { className: 'bar' }, ...choices, el('span', { className: 'gap' }),
        button('Back', () => go(at - 1), { disabled: at === 0 }),
        button('Skip', () => go(at + 1)),
        button('Show the result', () => go(pairs.length)))),
  );
}

function result() {
  const mine = pairs.map((_, i) => sideOf(i));
  const times = (side) => mine.filter((s) => s === side).length;
  const done = pairs.length - times(null);
  const agreed = pairs.filter((p, i) => mine[i] === p.reader).length;
  const opposite = pairs.filter((p, i) => mine[i] + p.reader === 'newnow' || mine[i] + p.reader === 'nownew').length;
  app.replaceChildren(
    el('h2', { textContent: 'Your choices' }),
    el('ul', {},
      el('li', { textContent: names.now + ' (in the app now): better ' + times('now') + ' times' }),
      el('li', { textContent: names.next + ' (the new one): better ' + times('new') + ' times' }),
      el('li', { textContent: 'Equally good: ' + times('same') + ', both bad: ' + times('neither') + ', not chosen: ' + times(null) })),
    el('p', { textContent: done ? 'You and the AI reader chose the same in ' + agreed + ' of ' + done + ', and the opposite in ' + opposite + '. The more often you agree, the more its verdict on all cases is worth.' : 'You have not chosen anything yet.' }),
    ...pairs.map((p, i) => el('details', {},
      el('summary', {}, p.description + ' ', el('code', { textContent: p.id })),
      el('div', {},
        el('p', { textContent: 'You: ' + nameOf(mine[i]) + '. The AI reader: ' + nameOf(p.reader) + '. ' + p.readerWhy }),
        el('p', { className: 'soft', textContent: 'Answer 1 was ' + (p.firstIsNew ? names.next : names.now) + ', answer 2 was ' + (p.firstIsNew ? names.now : names.next) + '.' }),
        button('Read it again', () => go(i))))),
    el('div', { className: 'bar' },
      ...(done < pairs.length ? [button('Go on reading', () => go(nextOpen()))] : []),
      button('Start again', () => { chosen = pairs.map(() => NONE); keep(); go(0); })),
  );
}
draw();
`;
