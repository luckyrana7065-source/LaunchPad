import { isNetworkError } from '@/lib/errors';
import { createResource, factChanged, isSettled } from './resource';

const deferred = <T,>() => {
  let resolve!: (v: T) => void;
  let reject!: (e: unknown) => void;
  const promise = new Promise<T>((res, rej) => {
    resolve = res;
    reject = rej;
  });
  return { promise, resolve, reject };
};

describe('createResource', () => {
  it('loads once, shares a running load, and serves fresh data from memory', async () => {
    let t = 0;
    const fetcher = jest.fn(async () => ['a']);
    const r = createResource(fetcher, { now: () => t, staleMs: 1000 });
    const [a, b] = await Promise.all([r.load(), r.load()]);
    expect(a).toEqual(['a']);
    expect(b).toBe(a);
    expect(fetcher).toHaveBeenCalledTimes(1);
    t = 999;
    await r.load();
    expect(fetcher).toHaveBeenCalledTimes(1);
    t = 1000;
    await r.load();
    expect(fetcher).toHaveBeenCalledTimes(2);
  });

  it('reloads after invalidate or force', async () => {
    const fetcher = jest.fn(async () => 1);
    const r = createResource(fetcher, { now: () => 0 });
    await r.load();
    r.invalidate();
    await r.load();
    await r.load({ force: true });
    expect(fetcher).toHaveBeenCalledTimes(3);
  });

  it('keeps the last value when a reload fails, and clears the error on success', async () => {
    let fail = false;
    const r = createResource(async () => {
      if (fail) throw new Error('offline');
      return 'v1';
    });
    await r.load();
    fail = true;
    await expect(r.load({ force: true })).rejects.toThrow('offline');
    expect(r.snapshot()).toMatchObject({ data: 'v1', loading: false });
    expect((r.snapshot().error as Error).message).toBe('offline');
    fail = false;
    await r.load({ force: true });
    expect(r.snapshot().error).toBeUndefined();
  });

  it('updates in memory and tells subscribers', async () => {
    const r = createResource(async () => [1, 2]);
    const listener = jest.fn();
    r.subscribe(listener);
    r.update((x) => [...x, 3]);
    expect(r.snapshot().data).toBeUndefined(); // nothing to change before the first load
    await r.load();
    listener.mockClear();
    r.update((x) => [...x, 3]);
    expect(r.snapshot().data).toEqual([1, 2, 3]);
    expect(listener).toHaveBeenCalledTimes(1);
  });

  it('after clear, a load still running for the last person is ignored', async () => {
    const d = deferred<string>();
    const r = createResource(() => d.promise);
    const p = r.load();
    r.clear();
    d.resolve('previous person');
    await p;
    expect(r.snapshot()).toEqual({ data: undefined, error: undefined, loading: false });
  });

  it('a newer load wins over an older one that answers later', async () => {
    const first = deferred<string>();
    const second = deferred<string>();
    const answers = [first.promise, second.promise];
    const r = createResource(() => answers.shift()!);
    const p1 = r.load();
    const p2 = r.load({ force: true });
    second.resolve('new');
    await p2;
    first.resolve('old');
    await p1;
    expect(r.snapshot().data).toBe('new');
  });

  it('keeps a change made while a load is running, even when the older answer lands after it', async () => {
    const second = deferred<string[]>();
    const answers = [Promise.resolve(['saved']), second.promise];
    const onLoaded = jest.fn();
    const r = createResource(() => answers.shift()!, { onLoaded });
    await r.load();
    const p = r.load({ force: true });
    r.update((l) => l.map(() => 'applied'));
    expect(r.snapshot().data).toEqual(['applied']);
    second.resolve(['saved', 'new']); // read before the change reached the server
    await expect(p).resolves.toEqual(['applied', 'applied']);
    expect(r.snapshot().data).toEqual(['applied', 'applied']);
    expect(onLoaded).toHaveBeenLastCalledWith(['applied', 'applied']);
  });

  it('applies a change made during the very first load', async () => {
    const d = deferred<number[]>();
    const r = createResource(() => d.promise);
    const p = r.load();
    r.update((l) => l.filter((n) => n !== 2));
    expect(r.snapshot().data).toBeUndefined();
    d.resolve([1, 2, 3]);
    await p;
    expect(r.snapshot().data).toEqual([1, 3]);
  });

  it('does not repeat a change on a load that started after it', async () => {
    const answers = [Promise.resolve([1]), Promise.resolve([1, 2])];
    const r = createResource(() => answers.shift()!);
    await r.load();
    r.update((l) => [...l, 2]);
    await r.load({ force: true });
    expect(r.snapshot().data).toEqual([1, 2]);
  });

  it('an invalidate during a load is not lost: the next load goes to the server and wins', async () => {
    const first = deferred<string>();
    const answers = [first.promise, Promise.resolve('new')];
    const fetcher = jest.fn(() => answers.shift()!);
    const r = createResource(fetcher);
    const p1 = r.load();
    r.invalidate();
    await expect(r.load()).resolves.toBe('new');
    first.resolve('old');
    await p1;
    expect(r.snapshot().data).toBe('new');
    expect(fetcher).toHaveBeenCalledTimes(2);
  });

  it('an invalidate during a load that then finishes still makes the next look reload', async () => {
    const first = deferred<string>();
    const answers = [first.promise, Promise.resolve('new')];
    const r = createResource(() => answers.shift()!);
    const p1 = r.load();
    r.invalidate();
    first.resolve('old');
    await p1;
    expect(r.snapshot().data).toBe('old');
    await expect(r.load()).resolves.toBe('new');
  });

  it('calls onLoaded with each successful load', async () => {
    const onLoaded = jest.fn();
    const r = createResource(async () => 'x', { onLoaded });
    await r.load();
    expect(onLoaded).toHaveBeenCalledWith('x');
  });

  it('a load that never answers fails after the time limit, and the next load starts afresh', async () => {
    jest.useFakeTimers();
    try {
      let calls = 0;
      const r = createResource(() => (++calls === 1 ? new Promise<string>(() => {}) : Promise.resolve('ok')), { timeoutMs: 1000 });
      const first = r.load();
      jest.advanceTimersByTime(1000);
      await expect(first).rejects.toThrow(/timed out/);
      expect(r.snapshot()).toMatchObject({ data: undefined, loading: false });
      expect(isNetworkError(r.snapshot().error)).toBe(true);
      await expect(r.load()).resolves.toBe('ok');
      expect(calls).toBe(2);
    } finally {
      jest.useRealTimers();
    }
  });
});

describe('restore', () => {
  it('shows a kept value at once, and the next load still asks the server', async () => {
    const fetcher = jest.fn(async () => 'new');
    const r = createResource<string>(fetcher);
    r.restore('kept');
    expect(r.snapshot()).toEqual({ data: 'kept', error: undefined, loading: false });
    await expect(r.load()).resolves.toBe('new');
    expect(fetcher).toHaveBeenCalledTimes(1);
  });

  it('never replaces something newer', async () => {
    const r = createResource<string>(async () => 'new');
    await r.load();
    r.restore('kept');
    expect(r.snapshot().data).toBe('new');
  });

  it('a kept value stays on screen when the refresh fails', async () => {
    const r = createResource<string>(async () => Promise.reject(new Error('offline')));
    r.restore('kept');
    await expect(r.load()).rejects.toThrow('offline');
    expect(r.snapshot()).toMatchObject({ data: 'kept', loading: false });
  });
});

describe('factChanged', () => {
  it('makes every value worked out from it load again at its next look, and leaves the others', async () => {
    const gaps = jest.fn(async () => 1);
    const jobs = jest.fn(async () => 2);
    const fromSkills = createResource(gaps, { from: ['goal', 'skills'] });
    const other = createResource(jobs);
    await Promise.all([fromSkills.load(), other.load()]);
    factChanged('skills');
    expect(gaps).toHaveBeenCalledTimes(1); // nothing is loaded for a screen nobody is looking at
    await Promise.all([fromSkills.load(), other.load()]);
    expect(gaps).toHaveBeenCalledTimes(2);
    expect(jobs).toHaveBeenCalledTimes(1);
    factChanged('answers');
    await fromSkills.load();
    expect(gaps).toHaveBeenCalledTimes(2);
  });
});

it('a screen waits until a value has loaded or failed', () => {
  expect(isSettled({ data: undefined, error: undefined })).toBe(false);
  expect(isSettled({ data: null, error: undefined })).toBe(true);
  expect(isSettled({ data: undefined, error: new Error('x') })).toBe(true);
});
