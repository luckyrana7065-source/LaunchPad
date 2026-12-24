import { resetRetryBudget } from '../retry';
import { resetScreen } from '../store/screen';

/**
 * A stand-in for lib/supabase that answers without a network. In a test file:
 *
 *   jest.mock('@/lib/supabase', () => jest.requireActual('@/lib/testing/fake-supabase'));
 *   beforeEach(resetFake);
 *   answerWith(({ on }) => (on === 'jobs' ? { data: [] } : undefined));
 *
 * A request nobody answered finds nothing: an empty list, or null for one row or a function. The
 * function `my_screen` is missing unless a test answers it, so each list is read by its own request.
 */
export type FakeRequest = { /** The table, or `rpc:<name>`. */ on: string; /** Each method called on it, with its arguments. */ calls: [string, unknown[]][] };
type Failure = { message: string; code?: string; hint?: string };
type Reply = { data?: unknown; error?: Failure | null; status?: number; count?: number };
type Answerer = (request: FakeRequest) => Reply | Promise<Reply> | undefined;

export const USER_ID = 'user-1';
export const requests: FakeRequest[] = [];
let answer: Answerer = () => undefined;

export const answerWith = (fn: Answerer) => void (answer = fn);
/** The arguments of a method called on a request: `argsOf(requests[0], 'insert')?.[0]`. */
export const argsOf = (request: FakeRequest | undefined, method: string) => request?.calls.find(([m]) => m === method)?.[1];
export const requestsOn = (on: string) => requests.filter((r) => r.on === on);

export function resetFake() {
  requests.length = 0;
  answer = () => undefined;
  resetScreen();
  resetRetryBudget();
}

const NO_FUNCTION: Reply = { error: { code: 'PGRST202', message: 'Could not find the function' }, status: 404 };
const nothingFound = ({ on, calls }: FakeRequest): Reply => {
  if (on === 'rpc:my_screen') return NO_FUNCTION;
  const called = (method: string) => calls.some(([m]) => m === method);
  return { data: called('select') && !called('maybeSingle') && !called('single') ? [] : null };
};

function start(on: string, first?: [string, unknown[]]) {
  const request: FakeRequest = { on, calls: first ? [first] : [] };
  const send = async () => {
    if (on !== 'rpc:my_screen') requests.push(request);
    const reply = (await answer(request)) ?? nothingFound(request);
    return { data: null, error: null, status: reply.error ? 400 : 200, ...reply };
  };
  const builder: object = new Proxy(
    {},
    {
      get: (_, method: string) => {
        if (method === 'then') return (done: (v: unknown) => unknown, failed: (e: unknown) => unknown) => send().then(done, failed);
        return (...args: unknown[]) => {
          request.calls.push([method, args]);
          return builder;
        };
      },
    },
  );
  return builder;
}

export const assertConfigured = () => {};
export const supabase = {
  auth: { getSession: async () => ({ data: { session: { user: { id: USER_ID } } }, error: null }) },
  from: (table: string) => start(table),
  rpc: (name: string, ...args: unknown[]) => start(`rpc:${name}`, ['rpc', args]),
};
