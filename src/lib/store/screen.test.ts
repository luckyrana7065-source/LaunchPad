import { answerWith, argsOf, resetFake, type FakeRequest } from '../testing/fake-supabase';
import { screenPart } from './screen';

jest.mock('@/lib/supabase', () => jest.requireActual('@/lib/testing/fake-supabase'));

const asked: string[][] = [];
const partsOf = (r: FakeRequest) => (argsOf(r, 'rpc')?.[0] as { parts: string[] }).parts;
/** The database function answers with `answer`, whatever was asked. */
const functionAnswers = (reply: Parameters<typeof answerWith>[0]) =>
  answerWith((r) => {
    if (r.on === 'rpc:my_screen') asked.push(partsOf(r));
    return reply(r);
  });

beforeEach(() => {
  resetFake();
  asked.length = 0;
  jest.spyOn(Math, 'random').mockReturnValue(0);
});
afterEach(() => jest.restoreAllMocks());

const never = () => Promise.reject(new Error('read directly'));

it('parts asked for together travel as one request', async () => {
  functionAnswers(() => ({ data: { jobs: [1], streak: { current: 2 } } }));
  await expect(Promise.all([screenPart('jobs', never), screenPart('streak', never), screenPart('jobs', never)])).resolves.toEqual([[1], { current: 2 }, [1]]);
  expect(asked).toEqual([['jobs', 'streak']]);
});

it('asks again for a part wanted later', async () => {
  functionAnswers(() => ({ data: { jobs: [1] } }));
  await screenPart('jobs', never);
  await screenPart('jobs', never);
  expect(asked).toEqual([['jobs'], ['jobs']]);
});

it('null is an answer: nothing is read twice for someone who has none', async () => {
  functionAnswers(() => ({ data: { goal: null } }));
  await expect(screenPart('goal', never)).resolves.toBeNull();
});

it('a database without the function is asked once, then each part is read by itself', async () => {
  functionAnswers(() => undefined);
  const direct = jest.fn(async () => 'read');
  await expect(Promise.all([screenPart('jobs', direct), screenPart('goal', direct)])).resolves.toEqual(['read', 'read']);
  await expect(screenPart('badges', direct)).resolves.toBe('read');
  expect(asked).toHaveLength(1);
  expect(direct).toHaveBeenCalledTimes(3);
});

it('a part this database doesn’t know is read by itself, the others are not', async () => {
  functionAnswers(() => ({ data: { jobs: [1] } }));
  const direct = jest.fn(async () => 'read');
  await expect(Promise.all([screenPart('jobs', never), screenPart('fit', direct)])).resolves.toEqual([[1], 'read']);
});

it('one broken part doesn’t take the others down: each is then read by itself, and the function is asked again next time', async () => {
  functionAnswers(() => ({ error: { code: '22P02', message: 'invalid input' }, status: 400 }));
  await expect(screenPart('jobs', async () => 'read')).resolves.toBe('read');
  await screenPart('jobs', async () => 'read');
  expect(asked).toHaveLength(2);
});

it.each([
  ['the phone is offline', { error: { message: 'TypeError: Network request failed' }, status: 0 }],
  ['the server is in trouble', { error: { message: 'busy' }, status: 503 }],
  ['the server gets too many requests', { error: { message: 'slow down' }, status: 429 }],
])('when %s it fails, without a burst of separate requests', async (_, reply) => {
  functionAnswers(() => reply);
  const direct = jest.fn();
  await expect(Promise.all([screenPart('jobs', direct), screenPart('goal', direct)])).rejects.toBeTruthy();
  expect(direct).not.toHaveBeenCalled();
});
