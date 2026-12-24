import { dataOf, isMissingFunction, runQuery } from './query';
import { resetRetryBudget } from './retry';

const failure = (status: number, code = 'X') => ({ data: null, error: { message: 'no', code, hint: 'try this' }, status });

beforeEach(() => {
  resetRetryBudget();
  jest.spyOn(Math, 'random').mockReturnValue(0); // no waiting between tries
});
afterEach(() => jest.restoreAllMocks());

describe('runQuery', () => {
  it('gives the data', async () => {
    await expect(runQuery(async () => ({ data: [1, 2], error: null }))).resolves.toEqual([1, 2]);
  });

  it('asks again when the server is in trouble', async () => {
    const request = jest.fn().mockResolvedValueOnce(failure(503)).mockResolvedValueOnce({ data: 'ok', error: null });
    await expect(runQuery(request)).resolves.toBe('ok');
    expect(request).toHaveBeenCalledTimes(2);
  });

  it('gives up on one that hangs before it is even sent (the session being renewed)', async () => {
    jest.useFakeTimers();
    const asked = runQuery(() => new Promise<never>(() => {}));
    const failed = expect(asked).rejects.toMatchObject({ name: 'TimeoutError' });
    await jest.advanceTimersByTimeAsync(30_000);
    await failed;
    jest.useRealTimers();
  });

  it('does not repeat a wrong request, and keeps what the server said about it', async () => {
    const request = jest.fn().mockResolvedValue(failure(400, '23514'));
    await expect(runQuery(request)).rejects.toMatchObject({ message: 'no', code: '23514', hint: 'try this', status: 400 });
    expect(request).toHaveBeenCalledTimes(1);
  });
});

it('null data is an answer, not an error', () => {
  expect(dataOf({ data: null, error: null })).toBeNull();
});

it('knows a database that doesn’t have a function yet from other errors', () => {
  expect(isMissingFunction({ code: 'PGRST202' })).toBe(true);
  expect(isMissingFunction({ code: '42883' })).toBe(true);
  expect(isMissingFunction({ code: '42501' })).toBe(false);
  expect(isMissingFunction(new Error('x'))).toBe(false);
  expect(isMissingFunction(null)).toBe(false);
});
