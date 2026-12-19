// HTTP flow for resume-ai, with auth and the quota RPC injected so it can be tested
// without Supabase. index.ts wires in the real clients.
import { type AiFeature, ResumeAiRequestSchema } from '../_shared/contracts/ai-api.ts';
import { errorResponse, HttpError, json, preflight, readJsonBody } from '../_shared/http.ts';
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
