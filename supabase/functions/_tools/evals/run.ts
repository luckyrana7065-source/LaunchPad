// Asks the real model, a few calls at a time. Trouble with the connection or the plan's limit is tried
// again and then reported as "could not run", never as a wrong answer.
import { AsyncLocalStorage } from 'node:async_hooks';
import { BRIDGE_TIMEOUT_MS, type BridgeDone, BridgeFailure } from '../../_shared/claude-bridge.ts';
import { type ClaudeRequest, type Effort, setBackupModels, setClaudeTransportForTests } from '../../_shared/claude.ts';
import type { ClaudeModel } from '../../_shared/models.ts';
import type { Failure, Saved, Store } from './store.ts';

export type JsonRequest = ClaudeRequest & { schema: Record<string, unknown> };
/** One call to the bridge. Throws BridgeFailure. */
export type Asker = (req: JsonRequest) => Promise<{ output: unknown } & BridgeDone>;

/** One question for a model: `run` makes exactly one call through claudeJson. */
export type Job<T> = {
  id: string;
  /** Which of the repeats, from 1. */
  n: number;
  model: ClaudeModel;
  /** Null keeps the feature's own setting. */
  effort: Effort | null;
  /** Other instructions than the feature's own. */
  system?: string;
  run(): Promise<T>;
};

export type Ran<T> = {
  ran: true;
  /** What was sent, for a second reader. */
  request: JsonRequest;
  saved: Saved;
  /** Read back from an earlier run instead of asked now. */
  again: boolean;
  /** The answer after the app's own checks, or why there is none. */
  value?: T;
  error?: unknown;
};
export type Outcome<T> = Ran<T> | { ran: false; reason: string };

/** A call that took this long was given up on, as the app would do. */
const TOO_SLOW_MS = BRIDGE_TIMEOUT_MS - 2_000;
const WAITS_MS = [5_000, 20_000, 60_000];
/** This many calls in a row without an answer: something is wrong that waiting a minute won't fix. */
export const STOP_AFTER = 6;

type Call = { job: Job<unknown>; saved?: Saved; request?: JsonRequest; again?: boolean };

class NotRun extends Error {}
/** Not a BridgeFailure, so the app's own circuit breaker doesn't count it. */
class NoAnswer extends Error {
  constructor(readonly failure: Failure) {
    super(failure);
  }
}

/** The same request gives the same fingerprint, on any computer. */
export async function fingerprint(req: JsonRequest): Promise<string> {
  const text = JSON.stringify([req.model, req.effort, req.system, req.content, req.schema]);
  const hash = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(text));
  return [...new Uint8Array(hash).slice(0, 8)].map((b) => b.toString(16).padStart(2, '0')).join('');
}

export type RunnerOptions = {
  ask: Asker;
  store: Store;
  /** The bridge takes three calls at once; two leave one for the app. */
  atOnce: number;
  /** Ask again although an answer is saved. */
  fresh?: boolean;
  sleep?: (ms: number) => Promise<void>;
  now?: () => number;
};

export class Runner {
  /** Why no more calls are made, once that is so. */
  stopped: string | null = null;
  /** Calls made now, not answers read back. */
  asked = 0;
  #inARow = 0;
  #whenStopped = Promise.withResolvers<void>();
  #call = new AsyncLocalStorage<Call>();
  #o: Required<RunnerOptions>;

  constructor({ ask, store, atOnce, fresh = false, sleep = (ms) => new Promise((r) => setTimeout(r, ms)), now = Date.now }: RunnerOptions) {
    this.#o = { ask, store, atOnce, fresh, sleep, now };
  }

  /** Runs every job and gives the outcomes in the same order. `onDone` hears of each as it finishes. */
  async all<T>(jobs: readonly Job<T>[], onDone: (outcome: Outcome<T>, index: number) => void = () => {}): Promise<Outcome<T>[]> {
    setClaudeTransportForTests({ json: (req) => this.#answer(req), stream: () => Promise.reject(new Error('test cases ask for whole answers')) });
    // One model at a time: a first answer the app would give to the backup model is scored as it is.
    setBackupModels(false);
    const out = new Array<Outcome<T>>(jobs.length);
    let next = 0;
    const worker = async () => {
      while (next < jobs.length) {
        const i = next++;
        out[i] = await this.#one(jobs[i]);
        onDone(out[i], i);
      }
    };
    try {
      await Promise.all(Array.from({ length: Math.min(this.#o.atOnce, jobs.length) }, worker));
    } finally {
      setClaudeTransportForTests(null);
      setBackupModels(true);
    }
    return out;
  }

  async #one<T>(job: Job<T>): Promise<Outcome<T>> {
    const call: Call = { job };
    const about = () => ({ ran: true as const, request: call.request!, saved: call.saved!, again: call.again! });
    try {
      const value = await this.#call.run(call, () => job.run());
      if (!call.saved) throw new Error('it never asked the model');
      return { ...about(), value };
    } catch (error) {
      if (error instanceof NotRun) return { ran: false, reason: error.message };
      // Claude answered, or refused to: what the app made of it is a result.
      if (call.saved) return { ...about(), error };
      return { ran: false, reason: `a mistake in the test itself: ${error instanceof Error ? error.message : String(error)}` };
    }
  }

  /** Stands in for the bridge while the app's own code runs. */
  async #answer(asked: JsonRequest) {
    const call = this.#call.getStore();
    if (!call) throw new Error('a model call outside a test');
    if (call.saved) throw new Error('a test makes one call');
    const { id, n, model, effort, system } = call.job;
    const req = { ...asked, model, effort: effort ?? asked.effort, system: system ?? asked.system };
    const print = await fingerprint(req);
    const found = this.#o.fresh ? undefined : this.#o.store.find(id, n, print);
    const saved = found ?? (await this.#ask(req, { id, n, print }));
    Object.assign(call, { saved, request: req, again: found !== undefined } satisfies Partial<Call>);
    if (saved.failure === 'too_slow') throw new NoAnswer(saved.failure);
    if (saved.failure) throw new BridgeFailure(saved.failure);
    const usage = { inputTokens: saved.tokensIn, outputTokens: saved.tokensOut, cacheReadTokens: 0, cacheWriteTokens: 0 };
    return { output: structuredClone(saved.output), servedModel: model, usage, costUsd: saved.usd, stopReason: null };
  }

  async #ask(req: JsonRequest, key: Pick<Saved, 'id' | 'n' | 'print'>): Promise<Saved> {
    const { ask, store, sleep, now } = this.#o;
    let slow = 0;
    for (let attempt = 0; ; attempt++) {
      if (this.stopped) throw new NotRun(this.stopped);
      const started = now();
      const about = () => ({ ...key, at: new Date(now()).toISOString(), model: req.model, effort: req.effort, ms: now() - started });
      this.asked++;
      try {
        const { output, servedModel, usage, costUsd } = await ask(req);
        if (servedModel && !servedModel.startsWith(req.model)) throw new NotRun(this.#failed(`answered by ${servedModel} instead of ${req.model}: that model's own limit on the plan may be reached, or the bridge was not restarted after an update`));
        this.#inARow = 0;
        // Cached input is input too: what the model read.
        const tokensIn = usage.inputTokens + usage.cacheReadTokens + usage.cacheWriteTokens;
        return store.add({ ...about(), tokensIn, tokensOut: usage.outputTokens, usd: costUsd, output });
      } catch (err) {
        if (!(err instanceof BridgeFailure)) throw err;
        const none = (failure: Failure): Saved => ({ ...about(), tokensIn: 0, tokensOut: 0, usd: 0, failure });
        if (err.code !== 'unavailable' && err.code !== 'cancelled') {
          this.#inARow = 0;
          return store.add(none(err.code));
        }
        const tooSlow = now() - started >= TOO_SLOW_MS;
        const why = this.#failed(
          err.status === 401
            ? 'the bridge refused the secret: tools/claude-bridge/.env must hold the BRIDGE_SECRET it was started with'
            : err.status
              ? "Claude gave no answer. Usually the plan's limit is reached; the bridge's window shows the reason"
              : tooSlow
                ? 'no answer within two minutes'
                : 'the bridge did not answer. Is its window still open?',
          err.status === 401,
        );
        if (this.stopped) throw new NotRun(this.stopped);
        // Not saved: on a quieter day it may be faster.
        if (tooSlow && ++slow === 2) return none('too_slow');
        if (attempt >= WAITS_MS.length) throw new NotRun(why);
        // Spread out, so calls that failed together don't come back together.
        await Promise.race([sleep(WAITS_MS[attempt] * (0.75 + Math.random() / 2)), this.#whenStopped.promise]);
      }
    }
  }

  /** Counts a call without an answer, and stops the run when there are too many in a row. */
  #failed(why: string, atOnce = false): string {
    if (atOnce || ++this.#inARow >= STOP_AFTER) {
      this.stopped ??= why;
      this.#whenStopped.resolve();
    }
    return why;
  }
}
