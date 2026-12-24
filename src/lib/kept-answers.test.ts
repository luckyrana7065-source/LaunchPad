import { forgetAnswers, keepAnswers } from './kept-answers';

const ask = (...answers: (string | Error)[]) =>
  jest.fn(async () => {
    const next = answers.shift()!;
    if (next instanceof Error) throw next;
    return next;
  });

it('the same question gets the same answer, while it is written and after', async () => {
  const kept = keepAnswers<string>();
  const ai = ask('first', 'second');
  const [a, b] = await Promise.all([kept.get('q', ai), kept.get('q', ai)]);
  expect([a, b, await kept.get('q', ai)]).toEqual(['first', 'first', 'first']);
  expect(ai).toHaveBeenCalledTimes(1);
});

it('another question, or the same after its answer was used, asks again', async () => {
  const kept = keepAnswers<string>();
  const ai = ask('first', 'other', 'second');
  await kept.get('q', ai);
  await expect(kept.get('q2', ai)).resolves.toBe('other');
  kept.used('q');
  await expect(kept.get('q', ai)).resolves.toBe('second');
});

it('a failure is not kept', async () => {
  const kept = keepAnswers<string>();
  const ai = ask(new Error('busy'), 'ok');
  await expect(kept.get('q', ai)).rejects.toThrow('busy');
  await expect(kept.get('q', ai)).resolves.toBe('ok');
});

it('nothing is left after signing out', async () => {
  const kept = keepAnswers<string>();
  const ai = ask('hers', 'his');
  await kept.get('q', ai);
  forgetAnswers();
  await expect(kept.get('q', ai)).resolves.toBe('his');
});
