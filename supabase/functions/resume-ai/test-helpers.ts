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
