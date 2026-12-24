import { assert, assertEquals, assertThrows } from 'jsr:@std/assert@1';
import { AI_FEATURES } from '../../_shared/contracts/ai-api.ts';
import { DRAFTS } from './drafts.ts';
import { HELP, parseArgs, UsageError } from './args.ts';

const parse = (line: string) => parseArgs(line.split(' ').filter(Boolean));

Deno.test('short names are enough, and long ones work too', () => {
  assertEquals(parse('rewrite').features, ['resume_rewrite']);
  assertEquals(parse('resume-rewrite').features, ['resume_rewrite']);
  assertEquals(parse('skill_check --model haiku').model, 'claude-haiku-5-5');
  assertEquals(parse('lesson feedback lesson').features, ['sprint_lesson', 'interview_feedback']);
  assertEquals(parse('all').features, [...AI_FEATURES]);
  assertEquals(parse('--core all').core, true);
});

Deno.test('a plain run asks each case once, two at a time, with the app\'s own settings', () => {
  const o = parse('rewrite');
  assertEquals([o.command, o.model, o.effort, o.repeat, o.atOnce, o.only, o.core, o.fresh, o.secondLook, o.verbose], ['run', undefined, undefined, 1, 2, [], false, false, false, false]);
});

Deno.test('compare takes a model, an effort, or both', () => {
  const o = parse('compare rewrite --with haiku --effort low --repeat 3');
  assertEquals([o.command, o.features, o.model, o.effort, o.repeat], ['compare', ['resume_rewrite'], 'claude-haiku-5-5', 'low', 3]);
  assertEquals(parse('compare tailor --effort low').command, 'compare');
  DRAFTS.resume_rewrite = 'on trial';
  assertEquals([parse('compare rewrite --draft').draft, parse('compare rewrite --with haiku').draft], [true, false]);
  // --with says what is meant even without the word.
  assertEquals(parse('tailor --with haiku').command, 'compare');
});

Deno.test('the other settings', () => {
  const o = parse('rewrite --only a,b --only c --fresh --second-look --verbose --at-once 1');
  assertEquals([o.only, o.fresh, o.secondLook, o.verbose, o.atOnce], [['a', 'b', 'c'], true, true, true, 1]);
  assertEquals(parse('list').command, 'list');
});

Deno.test('nothing, "help" or --help shows the help', () => {
  for (const line of ['', 'help', '--help', 'rewrite -h']) assertEquals(parse(line).command, 'help', line);
  for (const f of AI_FEATURES) assert(HELP.includes(f), f);
  assert(HELP.split('\n').every((l) => l.length <= 100), 'fits a terminal');
});

Deno.test('a typing mistake is answered with what would work', () => {
  const says = (line: string, words: string) => {
    const err = assertThrows(() => parse(line), UsageError);
    assert(err.message.includes(words), `${line}: ${err.message}`);
  };
  says('rewrit3', 'There are: resume_structure');
  says('resume', 'could be: resume_structure, resume_rewrite');
  says('rewrite --model gpt', 'claude-haiku-5-5');
  says('rewrite --model', '--model needs a value');
  says('rewrite --model --fresh', '--model needs a value');
  says('rewrite --repeat 0', 'from 1 to 5');
  says('rewrite --repeat many', 'from 1 to 5');
  says('rewrite --at-once 8', 'from 1 to 3');
  says('rewrite --efort low', '--efort is not something');
  says('--fresh', 'Which feature?');
  says('compare', 'Which feature?');
  says('compare rewrite', 'Compare with what?');
  says('compare summary --draft', 'No new instructions on trial for resume_summary');
});
