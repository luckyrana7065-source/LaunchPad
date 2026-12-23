// Fakes shared by the resume-ai Deno tests. No network, no Supabase.
import { type ClaudeRequest, setClaudeTransportForTests } from '../_shared/claude.ts';
import { BridgeFailure, type BridgeUsage } from '../_shared/claude-bridge.ts';
import { HttpError } from '../_shared/http.ts';
import type { ResumeContent } from '../_shared/contracts/resume.ts';
import type { QuotaRpc, ResumeAiDeps } from './handler.ts';

// deno-lint-ignore no-explicit-any
export type Params = any;

const USAGE: BridgeUsage = { inputTokens: 1200, outputTokens: 800, cacheReadTokens: 0, cacheWriteTokens: 0 };
const notStreaming = () => Promise.reject(new Error('this fake only answers JSON calls'));
const notJson = () => Promise.reject(new Error('this fake only answers streamed calls'));

/**
 * Installs a fake Claude in place of the bridge. `respond` gets the request (model, system, content,
 * effort, maxTokens, schema) and returns the JSON answer, or throws (a BridgeFailure, as the bridge would).
 */
export function fakeClaude(respond: (params: Params) => unknown) {
  const calls: Params[] = [];
  setClaudeTransportForTests({
    json: async (req: ClaudeRequest) => {
      calls.push(req);
      const output = await respond(req);
      return { output, servedModel: req.model, usage: { ...USAGE }, costUsd: 0, stopReason: 'end_turn' };
    },
    stream: notStreaming,
  });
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
  /** 'refusal' or 'max_tokens' fail the call after the text, as the bridge reports them. */
  stopReason?: string;
  model?: string;
  usage?: Partial<BridgeUsage>;
  /** Rejects before any text (e.g. the bridge can't be reached). */
  error?: unknown;
  /** Rejects after this many deltas have been written. */
  failAfter?: { deltas: number; error: unknown };
  /** Wait before each delta, so tests can act mid-stream. */
  delayMs?: number;
};

export type FakeStreamCall = { params: Params; signal?: AbortSignal };

/** Installs a fake Claude that streams like the bridge: text pieces, then the answer or a BridgeFailure. */
export function fakeClaudeStream(script: (params: Params) => FakeStreamScript) {
  const calls: FakeStreamCall[] = [];
  setClaudeTransportForTests({
    json: notJson,
    stream: async (req: ClaudeRequest, onText: (t: string) => void, signal?: AbortSignal) => {
      calls.push({ params: req, signal });
      const s = script(req);
      const cancelled = () => new BridgeFailure('cancelled');
      const wait = (ms: number) =>
        new Promise<void>((resolve, reject) => {
          if (signal?.aborted) return reject(cancelled());
          const t = setTimeout(resolve, ms);
          signal?.addEventListener('abort', () => (clearTimeout(t), reject(cancelled())), { once: true });
        });
      await wait(0);
      if (s.error) throw s.error;
      let text = '';
      for (const [i, d] of (s.deltas ?? []).entries()) {
        if (s.failAfter && s.failAfter.deltas === i) throw s.failAfter.error;
        await wait(s.delayMs ?? 0);
        text += d;
        onText(d);
      }
      if (s.failAfter && s.failAfter.deltas === (s.deltas ?? []).length) throw s.failAfter.error;
      if (signal?.aborted) throw cancelled();
      if (s.stopReason === 'refusal') throw new BridgeFailure('refusal');
      if (s.stopReason === 'max_tokens') throw new BridgeFailure('truncated');
      return {
        text,
        servedModel: s.model ?? req.model,
        usage: { inputTokens: 1200, outputTokens: 300, cacheReadTokens: 0, cacheWriteTokens: 0, ...s.usage },
        costUsd: 0,
        stopReason: s.stopReason ?? 'end_turn',
      };
    },
  });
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
