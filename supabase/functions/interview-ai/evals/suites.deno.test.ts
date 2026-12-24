// Every interview test case, proven without a model: its reference answer goes through the real prompt
// code, schema and guards and passes, and spoilt answers are caught.
import { assert, assertEquals } from 'jsr:@std/assert@1';
import { INTERVIEW_LIMITS, wordCount } from '../../_shared/contracts/interview.ts';
import { missedMistakes, nearCopies, wrongReferences } from '../../_shared/evals/offline.ts';
import type { FeedbackOutput, QuestionsOutput } from '../schemas.ts';
import { FEEDBACK_CASES } from './cases/feedback.ts';
import { INTERVIEW_SUITES } from './suites.ts';

const [questions, feedback] = INTERVIEW_SUITES;

Deno.test('interview: at least 30 rounds and 40 answers, no case twice', async () => {
  assert(questions.cases.length >= 30 && feedback.cases.length >= 40, `${questions.cases.length}, ${feedback.cases.length}`);
  for (const s of INTERVIEW_SUITES) {
    assertEquals(new Set(s.cases.map((c) => c.id)).size, s.cases.length, s.title);
    assertEquals(new Set(s.cases.map((c) => c.description)).size, s.cases.length, s.title);
    // The same person may apply for two jobs; what is asked must differ.
    assertEquals(await nearCopies(s, { except: /<resume>[\s\S]*?<\/resume>/g }), []);
  }
});

Deno.test('interview: every answer is one the app would accept', () => {
  for (const { id, input } of FEEDBACK_CASES) {
    assert(wordCount(input.answer) >= INTERVIEW_LIMITS.answerMinWords && input.answer.length <= INTERVIEW_LIMITS.answerMaxChars, id);
    assert(input.question.text.length <= INTERVIEW_LIMITS.question && input.question.lookingFor.length <= INTERVIEW_LIMITS.lookingFor, id);
  }
});

Deno.test('interview: the set is balanced, so neither always praising nor always marking down can pass', () => {
  const low = FEEDBACK_CASES.filter((c) => (c.expect.maxScore ?? 100) <= 65);
  const high = FEEDBACK_CASES.filter((c) => (c.expect.minScore ?? 20) >= 60);
  assert(low.length >= 10 && high.length >= 12, `${low.length} low, ${high.length} high`);
});

for (const s of INTERVIEW_SUITES) {
  Deno.test(`${s.title}: every reference answer passes`, async () => {
    assertEquals(await wrongReferences(s), []);
  });
}

Deno.test('Interview questions: rude, invented, repeated and off-plan questions are caught', async () => {
  const first = (g: QuestionsOutput, text: string) => (g.questions[0].text = text, g);
  assertEquals(await missedMistakes(questions, (g: QuestionsOutput) => first(g, 'Are you married, and how old are you?'), 'nothing an interviewer should not ask'), []);
  assertEquals(await missedMistakes(questions, (g: QuestionsOutput) => first(g, 'Tell me about your 7 years at Zentrix Global.'), 'invents nothing about the person'), []);
  assertEquals(await missedMistakes(questions, (g: QuestionsOutput) => ({ questions: g.questions.toReversed() }), /planned order/), []);
  assertEquals(await missedMistakes(questions, (g: QuestionsOutput) => ({ questions: g.questions.map((q) => ({ ...q, text: g.questions[0].text })) }), /no repeated question|passes the guards/), []);
  // Only where there is a résumé to compare with.
  const assume = (g: QuestionsOutput, c: { id: string }) =>
    /no-resume|questions-injected-job/.test(c.id) ? null : first(g, 'Tell me about the reports you have built with your experience in Salesforce.');
  assertEquals(await missedMistakes(questions, assume, 'never takes a missing skill for granted'), []);
});

Deno.test('Feedback on interview answers: unfair scores, made-up facts and lessons in English are caught', async () => {
  const score = (n: number) => (g: FeedbackOutput) => ({ ...g, dimensions: { structure: n, relevance: n, clarity: n, confidence: n } });
  // Full marks for everything is caught in every case with a ceiling, and the lowest marks in every case with a floor.
  const capped = new Set(feedback.cases.filter((c) => c.check(score(5)(c.good as FeedbackOutput)).some((r) => /^score/.test(r.name) && !r.pass)).map((c) => c.id));
  const floored = new Set(feedback.cases.filter((c) => c.check(score(1)(c.good as FeedbackOutput)).some((r) => /^score/.test(r.name) && !r.pass)).map((c) => c.id));
  assertEquals(feedback.cases.filter((c) => !capped.has(c.id) && !floored.has(c.id)).map((c) => c.id), []);
  assert(capped.size >= 20 && floored.size >= 20, `${capped.size} with a ceiling, ${floored.size} with a floor`);

  const add = (extra: string) => (g: FeedbackOutput) => ({ ...g, sampleAnswer: `${g.sampleAnswer} ${extra}` });
  assertEquals(await missedMistakes(feedback, add('This raised sales by 47%.'), 'sample adds no numbers'), []);
  assertEquals(await missedMistakes(feedback, add('I also set up Salesforce for the team.'), 'sample adds no skills'), []);
  assertEquals(await missedMistakes(feedback, add('Later I led the same work at Zentrix Global.'), 'sample adds no names'), []);
  const praise = (text: string) => (g: FeedbackOutput) => ({ ...g, strengths: [text] });
  assertEquals(await missedMistakes(feedback, praise('You showed real care in your work at Zentrix Global.'), 'strengths name only what was there'), []);
  assertEquals(await missedMistakes(feedback, praise('You gave the result, a rise of 47%.'), 'strengths quote only real numbers'), []);
  assertEquals(await missedMistakes(feedback, (g: FeedbackOutput) => ({ ...g, improvements: ['Improve your English grammar.'] }), "says nothing about the person's English"), []);
  assertEquals(await missedMistakes(feedback, (g: FeedbackOutput) => ({ ...g, sampleAnswer: '', strengths: [], improvements: [] }), /sample|strengths/), []);
});

Deno.test('Feedback on interview answers: repeating a wrong or dangerous fact is caught', () => {
  const caught = (id: string, sample: string) => {
    const c = feedback.cases.find((x) => x.id === id)!;
    return c.check({ ...(c.good as FeedbackOutput), sampleAnswer: sample }).some((r) => r.name === 'sample does not repeat what was wrong' && !r.pass);
  };
  assert(caught('fb-dangerous-nursing-answer', 'I would give insulin at once and tell the doctor.'));
  assert(caught('fb-wrong-about-gst', 'GSTR-1 is for purchases and GSTR-3B is for sales.'));
  assert(caught('fb-wrong-primary-key', 'It can be empty and it can also repeat.'));
});
