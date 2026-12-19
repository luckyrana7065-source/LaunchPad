// HTTP flow for resume-ai, with auth and the quota RPC injected so it can be tested
// without Supabase. index.ts wires in the real clients.
import { AiCallCancelled } from '../_shared/claude.ts';
import { type AiErrorCode, type AiFeature, ResumeAiRequestSchema, SUMMARY_STREAM_CONTENT_TYPE, type SummaryStreamEvent } from '../_shared/contracts/ai-api.ts';
import { CORS_HEADERS, errorPayload, errorResponse, HttpError, json, preflight, readJsonBody } from '../_shared/http.ts';
import { prepareResumeAi, type PreparedCall } from './actions.ts';
import { MAX_BODY_BYTES } from './schemas.ts';

export type QuotaRpc = (
  fn: 'consume_ai_quota' | 'refund_ai_quota',
  args: { uid: string; feat: AiFeature },
) => PromiseLike<{ data: unknown; error: { message: string } | null }>;

export type ResumeAiDeps = {
  /** Verifies the bearer token; throws HttpError 401. */
  authenticate: (req: Request) => Promise<{ id: string }>;
  /** Service-role RPC for the quota functions. */
  rpc: QuotaRpc;
};

export function createResumeAiHandler(deps: ResumeAiDeps): (req: Request) => Promise<Response> {
  return async (req) => {
    const started = Date.now();
    let prepared: PreparedCall | undefined;
    let bodyBytes: number | undefined;
    const res = await handle(req, deps, (p) => (prepared = p), (n) => (bodyBytes = n));
    // One line per request: action, sizes and status only, never résumé content.
    if (req.method !== 'OPTIONS') {
      console.log(
        JSON.stringify({
          fn: 'resume-ai',
          action: prepared?.action,
          feature: prepared?.feature,
          body_bytes: bodyBytes,
          ...prepared?.inputSize,
          status: res.status,
          ...(res.headers.get('content-type')?.startsWith(SUMMARY_STREAM_CONTENT_TYPE) ? { stream: true } : {}),
          ms: Date.now() - started,
        }),
      );
    }
    return res;
  };
}

async function handle(
  req: Request,
  deps: ResumeAiDeps,
  onPrepared: (p: PreparedCall) => void,
  onBody: (bytes: number) => void,
): Promise<Response> {
  try {
    const pre = preflight(req);
    if (pre) return pre;
    if (req.method !== 'POST') return json({ error: 'method_not_allowed' }, 405);

    // Authenticate before reading up to ~5.6 MB of body, so anonymous callers cost nothing.
    const user = await deps.authenticate(req);

    const body = await readJsonBody(req, MAX_BODY_BYTES);
    const declared = Number(req.headers.get('content-length') ?? '');
    if (Number.isFinite(declared) && declared > 0) onBody(declared);

    const parsed = ResumeAiRequestSchema.safeParse(body);
    if (!parsed.success) throw new HttpError(400, 'bad_request');

    // Validation that needs no model (PDF size/magic, résumé schema) runs before
    // any quota is spent.
    const call = prepareResumeAi(parsed.data);
    onPrepared(call);

    const consumed = await deps.rpc('consume_ai_quota', { uid: user.id, feat: call.feature });
    if (consumed.error) throw new Error(`consume_ai_quota failed: ${consumed.error.message}`);
    if (consumed.data !== true) throw new HttpError(429, 'quota_exceeded');

    const streamed = parsed.data.action === 'write_summary' && parsed.data.stream === true;
    if (streamed && call.runStream) return streamResponse(call, deps, user.id);

    try {
      return json(await call.run({ userId: user.id }));
    } catch (err) {
      // The user didn't get a result through no fault of theirs (provider down, model
      // refused, or the file couldn't be read): give the unit back.
      await refund(deps, user.id, call.feature);
      throw err;
    }
  } catch (err) {
    return errorResponse(err);
  }
}

async function refund(deps: ResumeAiDeps, uid: string, feat: AiFeature) {
  try {
    const { error } = await deps.rpc('refund_ai_quota', { uid, feat });
    if (error) console.error(JSON.stringify({ fn: 'resume-ai', feature: feat, error: 'refund_failed' }));
  } catch {
    console.error(JSON.stringify({ fn: 'resume-ai', feature: feat, error: 'refund_failed' }));
  }
}

/** One Server-Sent Event; data is JSON, so newlines in the text can't break the framing. */
export function sseFrame(e: SummaryStreamEvent): string {
  return `event: ${e.event}\ndata: ${JSON.stringify(e.data)}\n\n`;
}

/**
 * The streamed answer: meta, deltas, then done or error (contracts/ai-api.ts SummaryStreamEvent).
 * The quota unit was taken before this opens. Like the JSON path, it is given back when the model
 * fails, and kept when the answer arrives. If the app stops listening (the Stop button), the model
 * is stopped too, and the unit is kept: text was already shown, and the JSON path doesn't refund
 * a caller that gave up either.
 */
function streamResponse(call: PreparedCall, deps: ResumeAiDeps, uid: string): Response {
  const runStream = call.runStream!;
  const started = Date.now();
  const upstream = new AbortController();
  const encoder = new TextEncoder();
  let open = true;
  let end: 'done' | 'error' | 'cancelled' = 'cancelled';

  const pump = async (controller: ReadableStreamDefaultController<Uint8Array>) => {
    const send = (e: SummaryStreamEvent) => {
      if (!open) return;
      try {
        controller.enqueue(encoder.encode(sseFrame(e)));
      } catch {
        open = false;
      }
    };
    try {
      const out = await runStream({
        userId: uid,
        signal: upstream.signal,
        onMeta: (meta) => send({ event: 'meta', data: meta }),
        onText: (text) => send({ event: 'delta', data: { text } }),
      });
      end = 'done';
      send({ event: 'done', data: { summary: out.summary } });
    } catch (err) {
      if (!(err instanceof AiCallCancelled)) {
        end = 'error';
        await refund(deps, uid, call.feature);
        // Same codes as the JSON path's error bodies (HttpError codes are all AiErrorCodes).
        const { body } = errorPayload(err);
        send({ event: 'error', data: body as { error: AiErrorCode; error_id?: string } });
      }
    } finally {
      console.log(JSON.stringify({ fn: 'resume-ai', action: call.action, feature: call.feature, stream_end: end, ms: Date.now() - started }));
      if (open) {
        open = false;
        controller.close();
      }
    }
  };

  const body = new ReadableStream<Uint8Array>({
    // Not awaited: the stream is readable while the model is still writing.
    start(controller) {
      void pump(controller);
    },
    cancel() {
      open = false;
      upstream.abort();
    },
  });

  return new Response(body, {
    status: 200,
    headers: {
      ...CORS_HEADERS,
      'Content-Type': `${SUMMARY_STREAM_CONTENT_TYPE}; charset=utf-8`,
      'Cache-Control': 'no-store',
      'X-Content-Type-Options': 'nosniff',
      // Ask proxies not to buffer, so each delta reaches the app as it is written.
      'X-Accel-Buffering': 'no',
    },
  });
}
