// LaunchPad's Claude bridge: lets the Supabase Edge Functions run their AI calls through the Claude
// Agent SDK on this computer, signed in with your own Claude subscription. For personal use only:
// see README.md.
//
//   POST /v1/json    { model, system, content, schema, effort? }  → { output, servedModel, usage, costUsd, stopReason }
//   POST /v1/stream  { model, system, content, effort? }          → NDJSON: {"text":"…"} lines, then {"done":true,…} or {"error":"…"}
//   GET  /health                                                     → { ok: true }
//
// Every request needs "Authorization: Bearer $BRIDGE_SECRET". Listens on 127.0.0.1 only: reach it from
// Supabase through a tunnel (README.md).
import { query } from '@anthropic-ai/claude-agent-sdk';
import { mkdtempSync } from 'node:fs';
import { createServer } from 'node:http';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { Buffer } from 'node:buffer';
import { timingSafeEqual } from 'node:crypto';
import { BridgeError, limiter, readRequest, runJson, runStream } from './bridge.mjs';

const PORT = Number(process.env.PORT ?? 8787);
const SECRET = process.env.BRIDGE_SECRET ?? '';
const MAX_BODY_BYTES = 30 * 1024 * 1024; // job screenshots and résumé PDFs, base64
const MAX_CONCURRENT = Number(process.env.BRIDGE_MAX_CONCURRENT ?? 3);

if (SECRET.length < 32) {
  console.error('Set BRIDGE_SECRET to a long random string (32+ characters) first. See README.md.');
  process.exit(1);
}
if (process.env.ANTHROPIC_API_KEY) {
  console.warn('Note: ANTHROPIC_API_KEY is set in this shell. The bridge removes it, so your Claude sign-in is used.');
}

// An empty folder: queries run here, so nothing on this computer is in reach.
const WORK_DIR = mkdtempSync(join(tmpdir(), 'launchpad-bridge-'));
const run = limiter(MAX_CONCURRENT);

const authorized = (req) => {
  const got = Buffer.from(req.headers.authorization ?? '');
  const want = Buffer.from(`Bearer ${SECRET}`);
  return got.length === want.length && timingSafeEqual(got, want);
};

function readBody(req) {
  return new Promise((resolve, reject) => {
    const chunks = [];
    let size = 0;
    req.on('data', (c) => {
      size += c.length;
      if (size > MAX_BODY_BYTES) {
        reject(new BridgeError('bad_input', 'too_large'));
        req.destroy();
      } else chunks.push(c);
    });
    req.on('end', () => {
      try {
        resolve(JSON.parse(Buffer.concat(chunks).toString('utf8')));
      } catch {
        reject(new BridgeError('bad_input', 'json'));
      }
    });
    req.on('error', reject);
  });
}

const STATUS = { bad_input: 400, refusal: 422, truncated: 422, invalid_output: 502, unavailable: 503 };
const send = (res, status, body) => {
  res.writeHead(status, { 'content-type': 'application/json' });
  res.end(JSON.stringify(body));
};
const codeOf = (err) => (err instanceof BridgeError ? err.code : 'unavailable');
// One line per request: route, model, status, time and tokens. Never prompts or answers.
const log = (entry) => console.log(JSON.stringify({ at: new Date().toISOString(), ...entry }));

const server = createServer(async (req, res) => {
  const started = Date.now();
  if (req.method === 'GET' && req.url === '/health') return send(res, 200, { ok: true });
  if (!authorized(req)) {
    // Usually CLAUDE_BRIDGE_SECRET in Supabase is not the BRIDGE_SECRET this bridge was started with.
    log({ route: req.url, error: 'unauthorized', hint: 'the secret in Supabase does not match BRIDGE_SECRET' });
    return send(res, 401, { error: 'unauthorized' });
  }
  if (req.method !== 'POST' || (req.url !== '/v1/json' && req.url !== '/v1/stream')) return send(res, 404, { error: 'not_found' });

  const stream = req.url === '/v1/stream';
  const abortController = new AbortController();
  // The Edge Function went away (the app closed): stop the model.
  res.on('close', () => {
    if (!res.writableFinished) abortController.abort();
  });
  let body;
  try {
    body = readRequest(await readBody(req), { stream });
  } catch (err) {
    return send(res, 400, { error: codeOf(err) });
  }
  const ctx = { cwd: WORK_DIR, abortController };

  if (!stream) {
    try {
      const out = await run(() => runJson(query, body, ctx));
      log({ route: 'json', model: body.model, served: out.servedModel, ms: Date.now() - started, ...out.usage });
      return send(res, 200, out);
    } catch (err) {
      log({ route: 'json', model: body.model, error: codeOf(err), detail: err instanceof BridgeError ? err.message : `exception: ${err?.message ?? err}`.slice(0, 300), ms: Date.now() - started });
      if (!(err instanceof BridgeError)) console.error(err);
      return send(res, STATUS[codeOf(err)] ?? 503, { error: codeOf(err) });
    }
  }

  res.writeHead(200, { 'content-type': 'application/x-ndjson', 'cache-control': 'no-store' });
  const line = (obj) => res.write(`${JSON.stringify(obj)}\n`);
  try {
    const out = await run(() => runStream(query, body, ctx, (text) => line({ text })));
    line({ done: true, servedModel: out.servedModel, usage: out.usage, costUsd: out.costUsd, stopReason: out.stopReason });
    log({ route: 'stream', model: body.model, served: out.servedModel, ms: Date.now() - started, ...out.usage });
  } catch (err) {
    line({ error: abortController.signal.aborted ? 'cancelled' : codeOf(err) });
    log({ route: 'stream', model: body.model, error: codeOf(err), detail: err instanceof BridgeError ? err.message : `exception: ${err?.message ?? err}`.slice(0, 300), ms: Date.now() - started });
    if (!(err instanceof BridgeError) && !abortController.signal.aborted) console.error(err);
  }
  res.end();
});

server.requestTimeout = 0; // long lessons can take over a minute
server.listen(PORT, '127.0.0.1', () => {
  console.log(`LaunchPad Claude bridge on http://127.0.0.1:${PORT} (up to ${MAX_CONCURRENT} at once). Ctrl+C to stop.`);
});
