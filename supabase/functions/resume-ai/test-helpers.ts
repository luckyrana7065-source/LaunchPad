// Fakes shared by the resume-ai Deno tests. No network, no Supabase.
import Anthropic from '@anthropic-ai/sdk';
import { setClaudeClientForTests } from '../_shared/claude.ts';
import { HttpError } from '../_shared/http.ts';
import type { ResumeContent } from '../_shared/contracts/resume.ts';
import type { QuotaRpc, ResumeAiDeps } from './handler.ts';

// deno-lint-ignore no-explicit-any
export type Params = any;

/** Installs a fake Anthropic client; `respond` returns parsed_output or throws. */
export function fakeClaude(respond: (params: Params) => unknown) {
  const calls: Params[] = [];
  const fake = {
    beta: {
      messages: {
        parse: async (params: Params) => {
          calls.push(params);
          const parsed = await respond(params);
          return {
            model: 'fake-model',
            stop_reason: 'end_turn',
            usage: { input_tokens: 1200, output_tokens: 800, cache_read_input_tokens: 0 },
            parsed_output: parsed,
          };
        },
      },
    },
  };
  setClaudeClientForTests(fake as unknown as Anthropic);
  return calls;
}

export function fakeDeps(opts: { quota?: boolean; consumeError?: boolean; refundThrows?: boolean } = {}) {
  const rpcCalls: { fn: string; uid: string; feat: string }[] = [];
  const rpc: QuotaRpc = (fn, args) => {
    rpcCalls.push({ fn, ...args });
    if (fn === 'refund_ai_quota' && opts.refundThrows) return Promise.reject(new Error('network down'));
    if (fn === 'consume_ai_quota') {
      if (opts.consumeError) return Promise.resolve({ data: null, error: { message: 'boom' } });
      return Promise.resolve({ data: opts.quota ?? true, error: null });
    }
    return Promise.resolve({ data: null, error: null });
  };
  const deps: ResumeAiDeps = {
    authenticate: (req) => {
      if (req.headers.get('authorization') !== 'Bearer good-token') return Promise.reject(new HttpError(401, 'unauthorized'));
      return Promise.resolve({ id: 'user-123' });
    },
    rpc,
  };
  return { deps, rpcCalls };
}

export function post(body: unknown, headers: Record<string, string> = {}): Request {
  const text = typeof body === 'string' ? body : JSON.stringify(body);
  return new Request('http://localhost/resume-ai', {
    method: 'POST',
    headers: { authorization: 'Bearer good-token', 'content-type': 'application/json', ...headers },
    body: text,
  });
}

/** Runs fn with console.log/warn/error captured; returns everything that was printed. */
export async function captureConsole<T>(fn: () => Promise<T>): Promise<{ result: T; lines: string[] }> {
  const lines: string[] = [];
  const orig = { log: console.log, warn: console.warn, error: console.error, info: console.info, debug: console.debug };
  const grab = (...args: unknown[]) => lines.push(args.map((a) => (typeof a === 'string' ? a : JSON.stringify(a))).join(' '));
  console.log = console.warn = console.error = console.info = console.debug = grab;
  try {
    return { result: await fn(), lines };
  } finally {
    Object.assign(console, orig);
  }
}

export const PDF_B64 = btoa('%PDF-1.7\n%âãÏÓ\n1 0 obj << /Type /Catalog >> endobj\n%%EOF\n');

export const SAMPLE_RESUME: ResumeContent = {
  contact: {
    fullName: 'Priya Raghavan',
    email: 'priya.r@example.in',
    phone: '+91 98450 12345',
    location: 'Chennai, Tamil Nadu',
    links: [{ label: 'GitHub', url: 'github.com/priyar' }],
  },
  headline: 'Data Analyst',
  summary: '',
  experience: [
    {
      title: 'Data Analyst Intern',
      company: 'Zoho',
      location: 'Chennai',
      startDate: '2024-05',
      endDate: '2024-07',
      bullets: ['Built SQL reports on customer churn for the support team'],
    },
  ],
  projects: [],
  education: [
    { institution: 'Anna University', degree: 'B.Tech', field: 'Information Technology', startDate: '2021-08', endDate: null, score: 'CGPA 8.4/10' },
  ],
  skills: [{ label: 'Data', items: ['SQL', 'Excel', 'Python'] }],
  certifications: [],
  achievements: [],
  languages: ['English', 'Tamil'],
};

/** What a fake stream does: the text pieces it writes, how it ends, and where it fails. */
export type FakeStreamScript = {
  deltas?: string[];
  stopReason?: string;
  model?: string;
  usage?: Record<string, unknown>;
  /** Rejects before any text (e.g. a provider error when the stream opens). */
  error?: unknown;
  /** Rejects after this many deltas have been written. */
  failAfter?: { deltas: number; error: unknown };
  /** Wait before each delta, so tests can act mid-stream. */
  delayMs?: number;
};

export type FakeStreamCall = { params: Params; signal?: AbortSignal };

/**
 * Installs a fake Anthropic client whose beta.messages.stream behaves like the SDK's
 * BetaMessageStream as claudeStream uses it: on('text'), finalMessage(), currentMessage, and
 * an abort signal in the request options (aborting rejects with APIUserAbortError).
 */
export function fakeClaudeStream(script: (params: Params) => FakeStreamScript) {
  const calls: FakeStreamCall[] = [];
  const fake = {
    beta: {
      messages: {
        stream: (params: Params, options?: { signal?: AbortSignal }) => {
          const signal = options?.signal;
          calls.push({ params, signal });
          const s = script(params);
          const model = s.model ?? 'fake-model';
          const listeners: ((delta: string, snapshot: string) => void)[] = [];
          let current: { model: string; usage: { input_tokens: number; output_tokens: number } } | undefined;
          const aborted = () => new Anthropic.APIUserAbortError();
          const wait = (ms: number) =>
            new Promise<void>((resolve, reject) => {
              if (signal?.aborted) return reject(aborted());
              const t = setTimeout(resolve, ms);
              signal?.addEventListener('abort', () => (clearTimeout(t), reject(aborted())), { once: true });
            });
          const done = (async () => {
            await wait(0); // listeners attach first, as with the real SDK
            if (s.error) throw s.error;
            current = { model, usage: { input_tokens: 1200, output_tokens: 0 } };
            let text = '';
            for (const [i, d] of (s.deltas ?? []).entries()) {
              if (s.failAfter && s.failAfter.deltas === i) throw s.failAfter.error;
              await wait(s.delayMs ?? 0);
              text += d;
              current.usage.output_tokens += 10;
              for (const l of listeners) l(d, text);
            }
            if (s.failAfter && s.failAfter.deltas === (s.deltas ?? []).length) throw s.failAfter.error;
            if (signal?.aborted) throw aborted();
            return {
              model,
              stop_reason: s.stopReason ?? 'end_turn',
              usage: s.usage ?? { input_tokens: 1200, output_tokens: 300, cache_read_input_tokens: 0 },
              content: text ? [{ type: 'text', text }] : [],
            };
          })();
          done.catch(() => {}); // claudeStream awaits it; this only keeps an early rejection from being "unhandled"
          return {
            on(event: string, fn: (delta: string, snapshot: string) => void) {
              if (event === 'text') listeners.push(fn);
              return this;
            },
            finalMessage: () => done,
            get currentMessage() {
              return current;
            },
          };
        },
      },
    },
  };
  setClaudeClientForTests(fake as unknown as Anthropic);
  return calls;
}

export type SseEvent = { event: string; data: unknown };

/** Reads a whole text/event-stream body into its events (test-side; the app has its own parser). */
export async function readSse(res: Response): Promise<SseEvent[]> {
  const text = await res.text();
  return text
    .split('\n\n')
    .filter((block) => block.trim())
    .map((block) => {
      const lines = block.split('\n');
      const event = lines.find((l) => l.startsWith('event: '))?.slice(7) ?? 'message';
      const data = lines
        .filter((l) => l.startsWith('data: '))
        .map((l) => l.slice(6))
        .join('\n');
      return { event, data: JSON.parse(data) };
    });
}
