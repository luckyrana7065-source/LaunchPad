// The only way the AI calls reach Claude: the Claude Agent SDK on the owner's own computer, signed in
// with their Claude subscription (tools/claude-bridge, docs/claude-bridge.md).
//
// Set as Edge Function secrets (or in the shell, for evals and the prompt improver):
//   CLAUDE_BRIDGE_URL     the bridge's address: https through a tunnel, or http://127.0.0.1 on the same machine
//   CLAUDE_BRIDGE_SECRET  the same long random string the bridge was started with (BRIDGE_SECRET)
// Without them, every AI feature answers "AI unavailable".
//
// For personal use only: a Claude subscription is for one person's own use.
import { z } from 'zod';
import { HttpError } from './http.ts';

export type BridgeConfig = { url: string; secret: string };
export type BridgeUsage = { inputTokens: number; outputTokens: number; cacheReadTokens: number; cacheWriteTokens: number };
export type BridgeDone = { servedModel: string | null; usage: BridgeUsage; costUsd: number; stopReason: string | null };
export type BridgeCode = 'bad_input' | 'refusal' | 'truncated' | 'invalid_output' | 'unavailable' | 'cancelled';

/** A failure the bridge reported, or one reaching it. */
export class BridgeFailure extends Error {
  constructor(
    readonly code: BridgeCode,
    readonly status: number | null = null,
  ) {
    super(code);
    this.name = 'BridgeFailure';
  }
}

/** Lessons and job scans can take over a minute on the bridge too. */
export const BRIDGE_TIMEOUT_MS = 120_000;

let configOverride: BridgeConfig | null | undefined;
/** For tests: force the bridge on (a config) or off (null); undefined goes back to the secrets. */
export function setBridgeConfigForTests(config: BridgeConfig | null | undefined) {
  configOverride = config;
}

export function bridgeConfig(): BridgeConfig | null {
  if (configOverride !== undefined) return configOverride;
  const url = Deno.env.get('CLAUDE_BRIDGE_URL')?.trim().replace(/\/+$/, '');
  const secret = Deno.env.get('CLAUDE_BRIDGE_SECRET')?.trim();
  if (!url || !secret) return null;
  // Content leaves Supabase for it: only over HTTPS (or to a bridge on this machine, for local runs).
  if (!/^https:\/\//.test(url) && !/^http:\/\/(127\.0\.0\.1|localhost)(:\d+)?$/.test(url)) {
    console.error(JSON.stringify({ bridge: 'ignored', reason: 'CLAUDE_BRIDGE_URL must be https' }));
    return null;
  }
  return { url, secret };
}

const CODES = new Set<BridgeCode>(['bad_input', 'refusal', 'truncated', 'invalid_output', 'unavailable', 'cancelled']);
const asCode = (v: unknown): BridgeCode => (typeof v === 'string' && CODES.has(v as BridgeCode) ? (v as BridgeCode) : 'unavailable');

/**
 * The schema the model must follow, as JSON Schema for the Agent SDK. Claude Code reads draft-07 and
 * refuses a schema that names another dialect, so it is draft-07 with no "$schema" line.
 */
export function jsonSchemaOf(schema: z.ZodType): Record<string, unknown> {
  const { $schema: _dialect, ...rest } = z.toJSONSchema(schema, { target: 'draft-7', io: 'input', unrepresentable: 'any' }) as Record<string, unknown>;
  return rest;
}

type BridgeBody = { model: string; system: string; content: unknown[]; effort?: string; schema?: Record<string, unknown> };

async function post(cfg: BridgeConfig, path: string, body: BridgeBody, signal?: AbortSignal): Promise<Response> {
  const timeout = AbortSignal.timeout(BRIDGE_TIMEOUT_MS);
  try {
    return await fetch(`${cfg.url}${path}`, {
      method: 'POST',
      headers: {
        authorization: `Bearer ${cfg.secret}`,
        'content-type': 'application/json',
        // ngrok's free addresses put a warning page in front of browser-like requests; this skips it.
        'ngrok-skip-browser-warning': '1',
      },
      body: JSON.stringify(body),
      signal: signal ? AbortSignal.any([signal, timeout]) : timeout,
    });
  } catch (err) {
    if (signal?.aborted) throw new BridgeFailure('cancelled');
    // Not reachable: the computer is asleep, the bridge or the tunnel is not running, or it timed out.
    const why = err instanceof Error ? `${err.name}: ${err.message}`.slice(0, 200) : 'error';
    console.error(JSON.stringify({ bridge: 'unreachable', host: new URL(cfg.url).host, error: why }));
    throw new BridgeFailure('unavailable');
  }
}

async function failureOf(res: Response): Promise<BridgeFailure> {
  const body = await res.json().catch(() => ({}));
  const hint =
    res.status === 401
      ? 'CLAUDE_BRIDGE_SECRET does not match the BRIDGE_SECRET the bridge was started with'
      : res.status === 530 || res.status === 404 || res.status === 502
        ? 'the tunnel address is not live: restart the tunnel and set CLAUDE_BRIDGE_URL to its new address'
        : undefined;
  console.error(JSON.stringify({ bridge: 'http_error', status: res.status, error: (body as { error?: unknown }).error ?? null, hint }));
  return new BridgeFailure(res.status === 401 ? 'unavailable' : asCode((body as { error?: unknown }).error), res.status);
}

/** A structured answer from the bridge: the raw JSON the model gave, to be checked by the caller's schema. */
export async function bridgeJson(cfg: BridgeConfig, body: BridgeBody & { schema: Record<string, unknown> }): Promise<{ output: unknown } & BridgeDone> {
  const res = await post(cfg, '/v1/json', body);
  if (!res.ok) throw await failureOf(res);
  const data = (await res.json().catch(() => null)) as ({ output?: unknown } & Partial<BridgeDone>) | null;
  if (!data || data.output === undefined) throw new BridgeFailure('invalid_output');
  return { output: data.output, ...doneOf(data) };
}

function doneOf(d: Partial<BridgeDone>): BridgeDone {
  const u = (d.usage ?? {}) as Partial<BridgeUsage>;
  const n = (v: unknown) => (typeof v === 'number' && Number.isFinite(v) && v >= 0 ? v : 0);
  return {
    servedModel: typeof d.servedModel === 'string' ? d.servedModel : null,
    usage: { inputTokens: n(u.inputTokens), outputTokens: n(u.outputTokens), cacheReadTokens: n(u.cacheReadTokens), cacheWriteTokens: n(u.cacheWriteTokens) },
    costUsd: n(d.costUsd),
    stopReason: typeof d.stopReason === 'string' ? d.stopReason : null,
  };
}

/** A text answer from the bridge, streamed: onText gets each piece as it arrives. */
export async function bridgeStream(cfg: BridgeConfig, body: BridgeBody, onText: (t: string) => void, signal?: AbortSignal): Promise<{ text: string } & BridgeDone> {
  const res = await post(cfg, '/v1/stream', body, signal);
  if (!res.ok || !res.body) throw await failureOf(res);
  const reader = res.body.pipeThrough(new TextDecoderStream()).getReader();
  let buffer = '';
  let text = '';
  try {
    while (true) {
      let chunk;
      try {
        chunk = await reader.read();
      } catch {
        throw new BridgeFailure(signal?.aborted ? 'cancelled' : 'unavailable');
      }
      if (chunk.done) break;
      buffer += chunk.value;
      let nl;
      while ((nl = buffer.indexOf('\n')) >= 0) {
        const line = buffer.slice(0, nl).trim();
        buffer = buffer.slice(nl + 1);
        if (!line) continue;
        let msg: { text?: unknown; done?: unknown; error?: unknown } & Partial<BridgeDone>;
        try {
          msg = JSON.parse(line);
        } catch {
          throw new BridgeFailure('invalid_output');
        }
        if (typeof msg.text === 'string') {
          text += msg.text;
          onText(msg.text);
        } else if (msg.error !== undefined) throw new BridgeFailure(asCode(msg.error));
        else if (msg.done) return { text, ...doneOf(msg) };
      }
    }
  } finally {
    reader.releaseLock();
  }
  // The stream ended without saying it was done: the bridge or tunnel dropped.
  throw new BridgeFailure(signal?.aborted ? 'cancelled' : 'unavailable');
}

/** The HttpError the app understands, as for the API path. */
export function httpErrorOf(code: BridgeCode): HttpError {
  if (code === 'bad_input' || code === 'truncated') return new HttpError(422, 'unreadable');
  if (code === 'refusal') return new HttpError(422, 'ai_unavailable');
  if (code === 'invalid_output') return new HttpError(502, 'ai_unavailable');
  return new HttpError(503, 'ai_unavailable');
}
