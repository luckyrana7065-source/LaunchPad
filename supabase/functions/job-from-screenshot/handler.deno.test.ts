import Anthropic from '@anthropic-ai/sdk';
import { assert, assertEquals, assertFalse, assertMatch } from 'jsr:@std/assert@1';
import { MAX_IMAGE_BYTES } from '../_shared/contracts/ai-api.ts';
import { promptVersion } from '../_shared/contracts/ai-feedback.ts';
import { EMPTY_RESUME } from '../_shared/contracts/resume.ts';
import { setClaudeClientForTests } from '../_shared/claude.ts';
import { jobFingerprint } from './fingerprint.ts';
import { createHandler, EXTRACTION_MAX_TOKENS, type LogEntry } from './handler.ts';
import { decodedLength, headBytes, magicMatches, MAX_BODY_BYTES } from './images.ts';
import { normalizeJob } from './normalize.ts';
import { EXTRACTION_SYSTEM_PROMPT } from './prompts.ts';
import {
  authenticate,
  captureConsole,
  DESCRIPTION,
  extracted,
  FakeStore,
  installFakeClaude,
  JPEG,
  OTHER_USER,
  PNG,
  post,
  toBase64,
  USER,
  WEBP,
} from './testing.ts';

const NOW = new Date('2026-12-18T12:00:00Z');

function setup(opts: { skills?: string[]; resume?: boolean } = {}) {
  const store = new FakeStore();
  store.skills[USER] = opts.skills ?? ['SQL', 'Excel'];
  if (opts.resume) store.resumes.push({ id: '33333333-3333-4333-8333-333333333333', user_id: USER, content: EMPTY_RESUME, is_primary: true, updated_at: '2026-12-10' });
  const logs: LogEntry[] = [];
  const handler = createHandler({ authenticate, store, now: () => NOW, log: (e) => logs.push(e) });
  return { store, logs, handler };
}

const body = (images = [{ mediaType: 'image/jpeg', base64: JPEG }], extra: Record<string, unknown> = {}) => ({ images, ...extra });

/** Runs a request with console output captured (claude.ts logs usage on every call). */
async function call(handler: (r: Request) => Promise<Response>, req: Request) {
  const { result: res } = await captureConsole(() => handler(req));
  return { status: res.status, json: res.status === 204 ? null : await res.json(), headers: res.headers };
}

// ---------------------------------------------------------------------------
// Request handling
// ---------------------------------------------------------------------------

Deno.test('OPTIONS preflight → 204 with CORS headers', async () => {
  const { handler } = setup();
  const res = await handler(new Request('http://localhost/job', { method: 'OPTIONS' }));
  assertEquals(res.status, 204);
  assertEquals(res.headers.get('Access-Control-Allow-Origin'), '*');
});

Deno.test('non-POST → 405', async () => {
  const { handler } = setup();
  const r = await call(handler, post(null, { method: 'GET' }));
  assertEquals(r.status, 405);
  assertEquals(r.json, { error: 'bad_request' });
});

Deno.test('no or bad token → 401 before the body is read', async () => {
  const { handler, store } = setup();
  assertEquals((await call(handler, post(body(), { token: null }))).status, 401);
  assertEquals((await call(handler, post(body(), { token: 'nope' }))).json, { error: 'unauthorized' });
  assertEquals(store.consumed, 0);
});

Deno.test('invalid JSON or schema → 400 bad_request', async () => {
  const { handler, store } = setup();
  const cases: unknown[] = [
    '{not json',
    {},
    { images: [] },
    { images: [{ mediaType: 'image/gif', base64: JPEG }] },
    { images: [{ mediaType: 'image/jpeg', base64: 'not base64!' }] },
    { images: Array(4).fill({ mediaType: 'image/jpeg', base64: JPEG }) },
    body(undefined, { resumeId: 'not-a-uuid' }),
  ];
  for (const c of cases) {
    const r = await call(handler, post(c));
    assertEquals(r.status, 400, JSON.stringify(c).slice(0, 60));
    assertEquals(r.json, { error: 'bad_request' });
  }
  assertEquals(store.consumed, 0);
});

Deno.test('body over the limit → 413 without reading it all', async () => {
  const { handler } = setup();
  const huge = 'A'.repeat(MAX_BODY_BYTES + 10);
  const r = await call(handler, post(`{"images":[{"mediaType":"image/jpeg","base64":"${huge}"}]}`));
  assertEquals(r.status, 413);
  assertEquals(r.json, { error: 'payload_too_large' });
});

Deno.test('one image over MAX_IMAGE_BYTES decoded → 413, quota untouched', async () => {
  const { handler, store } = setup();
  // Starts with a JPEG signature, decodes to MAX_IMAGE_BYTES + 3 bytes.
  const big = JPEG.slice(0, 4) + 'A'.repeat(Math.ceil(((MAX_IMAGE_BYTES + 3) * 4) / 3 / 4) * 4 - 4);
  assert(decodedLength(big) > MAX_IMAGE_BYTES);
  const r = await call(handler, post(body([{ mediaType: 'image/jpeg', base64: JPEG }, { mediaType: 'image/jpeg', base64: big }])));
  assertEquals(r.status, 413);
  assertEquals(store.consumed, 0);
});

Deno.test('three images each just under the limit fit in the body limit', () => {
  const b64Len = Math.ceil((MAX_IMAGE_BYTES * 4) / 3);
  assert(3 * b64Len + 200 < MAX_BODY_BYTES);
});

Deno.test('magic bytes must match the declared type → else 422 unreadable', async () => {
  const { handler, store } = setup();
  for (const [mediaType, base64] of [
    ['image/png', JPEG],
    ['image/jpeg', PNG],
    ['image/webp', PNG],
    ['image/jpeg', toBase64([0x25, 0x50, 0x44, 0x46, 0x2d, 0x31])], // a PDF
  ]) {
    const r = await call(handler, post(body([{ mediaType, base64 }])));
    assertEquals(r.status, 422, mediaType);
    assertEquals(r.json, { error: 'unreadable' });
  }
  assertEquals(store.consumed, 0);
});

Deno.test('magic byte helpers recognise each format', () => {
  assert(magicMatches('image/jpeg', headBytes(JPEG)));
  assert(magicMatches('image/png', headBytes(PNG)));
  assert(magicMatches('image/webp', headBytes(WEBP)));
  assertFalse(magicMatches('image/webp', headBytes(toBase64([0x52, 0x49, 0x46, 0x46, 0, 0, 0, 0, 0x41, 0x56, 0x49, 0x20])))); // RIFF AVI
  assertEquals(decodedLength('QUJD'), 3);
  assertEquals(decodedLength('QUI='), 2);
  assertEquals(decodedLength('QQ=='), 1);
});

// ---------------------------------------------------------------------------
// Quota and extraction
// ---------------------------------------------------------------------------

Deno.test('quota exhausted → 429 quota_exceeded and no model call', async () => {
  const { handler, store } = setup();
  store.quotaLeft = 0;
  const fake = installFakeClaude(extracted());
  const r = await call(handler, post(body()));
  assertEquals(r.status, 429);
  assertEquals(r.json, { error: 'quota_exceeded' });
  assertEquals(fake.calls.length, 0);
});

Deno.test('success: images in order then the instruction, low effort, job saved privately and linked', async () => {
  const { handler, store, logs } = setup();
  const fake = installFakeClaude(extracted());
  const images = [
    { mediaType: 'image/png', base64: PNG },
    { mediaType: 'image/jpeg', base64: JPEG },
    { mediaType: 'image/webp', base64: WEBP },
  ];
  const r = await call(handler, post(body(images)));
  assertEquals(r.status, 200);
  assertEquals(r.headers.get('Cache-Control'), 'no-store');

  const params = fake.calls[0] as { system: string; max_tokens: number; output_config: { effort: string }; messages: { content: { type: string; source?: { media_type: string; data: string }; text?: string }[] }[] };
  assertEquals(params.system, EXTRACTION_SYSTEM_PROMPT);
  assertEquals(params.max_tokens, EXTRACTION_MAX_TOKENS);
  assertEquals(params.output_config.effort, 'low');
  const content = params.messages[0].content;
  assertEquals(content.map((c) => c.type), ['image', 'image', 'image', 'text']);
  assertEquals(content.slice(0, 3).map((c) => c.source?.media_type), ['image/png', 'image/jpeg', 'image/webp']);
  assertEquals(content[1].source?.data, JPEG);
  assertMatch(content[3].text!, /3 screenshots.*Today is 2026-12-18/s);

  assertEquals(r.json.duplicate, false);
  assertEquals(r.json.job.title, 'Data Analyst');
  assertEquals(r.json.job.required_skills, ['SQL', 'MS Excel']);
  assertEquals(r.json.job.salary_currency, 'INR');
  assert(r.json.fit !== null);
  assertEquals(r.json.fit.formulaVersion, 1);
  assertMatch(r.json.meta.callId, /^[0-9a-f-]{36}$/);
  assertEquals(r.json.meta.promptVersion, promptVersion(EXTRACTION_SYSTEM_PROMPT));

  const saved = store.jobs[0];
  assertEquals([saved.source, saved.submitted_by], ['user_screenshot', USER]);
  assertMatch(saved.fingerprint!, /^[0-9a-f]{64}$/);
  const stored = store.jobs[0] as unknown as Record<string, unknown>;
  assertEquals([stored.is_public, stored.status], [false, 'active']);
  assertEquals(store.userJobs, [{ user_id: USER, job_id: saved.id, fit_score: r.json.fit.score, fit_breakdown: r.json.fit, tracker_status: 'saved' }]);
  assertEquals([store.consumed, store.refunded], [1, 0]);
  assertEquals(logs.at(-1)?.status, 200);
  assertEquals(logs.at(-1)?.images, 3);
});

Deno.test('not a job posting → 422, quota is NOT refunded, nothing saved', async () => {
  const { handler, store } = setup();
  installFakeClaude(extracted({ isJobPosting: false, title: '' }));
  const r = await call(handler, post(body()));
  assertEquals(r.status, 422);
  assertEquals(r.json, { error: 'not_a_job_posting' });
  assertEquals([store.consumed, store.refunded, store.jobs.length, store.userJobs.length], [1, 0, 0, 0]);
});

Deno.test('provider error → 503 ai_unavailable and the quota is refunded', async () => {
  const { handler, store } = setup();
  installFakeClaude(new Anthropic.InternalServerError(529, { type: 'error' }, 'overloaded', new Headers()));
  const r = await call(handler, post(body()));
  assertEquals(r.status, 503);
  assertEquals(r.json, { error: 'ai_unavailable' });
  assertEquals([store.consumed, store.refunded], [1, 1]);
  assertEquals(store.quotaLeft, 3);
});

Deno.test('provider 400 (bad image) → 422 unreadable and refunded', async () => {
  const { handler, store } = setup();
  installFakeClaude(new Anthropic.BadRequestError(400, { type: 'error' }, 'Could not process image', new Headers()));
  const r = await call(handler, post(body()));
  assertEquals(r.status, 422);
  assertEquals(r.json, { error: 'unreadable' });
  assertEquals(store.refunded, 1);
});

Deno.test('truncated output (max_tokens) → unreadable and refunded', async () => {
  const { handler, store } = setup();
  installFakeClaude(extracted(), 'max_tokens');
  const r = await call(handler, post(body()));
  assertEquals([r.status, r.json.error], [422, 'unreadable']);
  assertEquals(store.refunded, 1);
});

Deno.test('model refusal → ai_unavailable and refunded', async () => {
  const { handler, store } = setup();
  installFakeClaude(extracted(), 'refusal');
  const r = await call(handler, post(body()));
  assertEquals(r.json.error, 'ai_unavailable');
  assertEquals(store.refunded, 1);
});

Deno.test('database failure after extraction → 500 with error id, refunded', async () => {
  const { handler, store } = setup();
  installFakeClaude(extracted());
  store.failUpsert = true;
  const r = await call(handler, post(body()));
  assertEquals(r.status, 500);
  assertEquals(r.json.error, 'internal_error');
  assertMatch(r.json.error_id, /^[0-9a-f-]{36}$/);
  assertEquals(store.refunded, 1);
});

// ---------------------------------------------------------------------------
// De-duplication
// ---------------------------------------------------------------------------

Deno.test('duplicate posting: existing job reused untouched, duplicate=true', async () => {
  const { handler, store } = setup();
  installFakeClaude(extracted({ title: 'DATA ANALYST', companyName: 'acme analytics', location: 'Bengaluru,  Karnataka' }));
  const fp = await jobFingerprint(normalizeJob(extracted(), NOW));
  const existing = store.addJob({ fingerprint: fp, title: 'Data Analyst', company_name: 'Acme Analytics', description_text: 'original text' });
  const r = await call(handler, post(body()));
  assertEquals(r.status, 200);
  assertEquals(r.json.duplicate, true);
  assertEquals(r.json.job.id, existing.id);
  assertEquals(r.json.job.description_text, 'original text');
  assertEquals(store.inserts, 0);
  assertEquals(store.jobs.length, 1);
  assertEquals(store.userJobs[0].job_id, existing.id);
});

Deno.test('employer-posted jobs with the same fingerprint are never reused', async () => {
  const { handler, store } = setup();
  installFakeClaude(extracted());
  const fp = await jobFingerprint(normalizeJob(extracted(), NOW));
  store.addJob({ fingerprint: fp, source: 'employer_posted' });
  const r = await call(handler, post(body()));
  assertEquals(r.json.duplicate, false);
  assertEquals(store.inserts, 1);
});

Deno.test('insert race on the unique index: re-selects the winner', async () => {
  const { handler, store, logs } = setup();
  installFakeClaude(extracted());
  store.raceOnInsert = true;
  const r = await call(handler, post(body()));
  assertEquals(r.status, 200);
  assertEquals(r.json.duplicate, true);
  assertEquals(r.json.job.title, 'Winner of the race');
  assertEquals(store.jobs.length, 1);
  assertEquals(logs.at(-1)?.insert_race, true);
});

Deno.test('re-scanning a job keeps the user’s tracker status', async () => {
  const { handler, store } = setup();
  installFakeClaude(extracted());
  await call(handler, post(body()));
  store.userJobs[0].tracker_status = 'interview';
  const r = await call(handler, post(body()));
  assertEquals(r.json.duplicate, true);
  assertEquals(store.userJobs.length, 1);
  assertEquals(store.userJobs[0].tracker_status, 'interview');
});

// ---------------------------------------------------------------------------
// Fit
// ---------------------------------------------------------------------------

Deno.test('no résumé and no skills → fit null, job still linked', async () => {
  const { handler, store } = setup({ skills: [] });
  installFakeClaude(extracted());
  const r = await call(handler, post(body()));
  assertEquals(r.status, 200);
  assertEquals(r.json.fit, null);
  assertEquals(store.userJobs[0].fit_score, null);
  assertEquals(store.userJobs[0].fit_breakdown, null);
});

Deno.test('résumé but no skills → fit computed', async () => {
  const { handler } = setup({ skills: [], resume: true });
  installFakeClaude(extracted());
  const r = await call(handler, post(body()));
  assert(r.json.fit !== null);
});

Deno.test('someone else’s résumé id → 404 before quota or model are used', async () => {
  const { handler, store } = setup();
  store.resumes.push({ id: '44444444-4444-4444-8444-444444444444', user_id: OTHER_USER, content: EMPTY_RESUME, is_primary: true, updated_at: '2026-12-01' });
  const fake = installFakeClaude(extracted());
  const r = await call(handler, post(body(undefined, { resumeId: '44444444-4444-4444-8444-444444444444' })));
  assertEquals(r.status, 404);
  assertEquals(r.json, { error: 'bad_request' });
  assertEquals([store.consumed, fake.calls.length], [0, 0]);
});

// ---------------------------------------------------------------------------
// Privacy
// ---------------------------------------------------------------------------

Deno.test('logs carry sizes and counts only: no job text, no image data', async () => {
  const store = new FakeStore();
  store.skills[USER] = ['SQL'];
  const handler = createHandler({ authenticate, store, now: () => NOW }); // default console logger
  installFakeClaude(extracted({ title: 'Secret Title Zebra', companyName: 'Hush Corp', location: 'Atlantis' }));
  const { result: res, output } = await captureConsole(() => handler(post(body([{ mediaType: 'image/png', base64: PNG }]))));
  assertEquals(res.status, 200);
  assert(output.includes('"fn":"job-from-screenshot"'));
  assert(output.includes('"status":200'));
  for (const secret of ['Secret Title Zebra', 'Hush Corp', 'Atlantis', 'Power BI', DESCRIPTION.slice(0, 30), PNG.slice(0, 24), 'acme.example.com']) {
    assertFalse(output.includes(secret), `log leaked: ${secret}`);
  }
});

Deno.test('error logs carry no job text either', async () => {
  const store = new FakeStore();
  store.skills[USER] = ['SQL'];
  store.failUpsert = true;
  const handler = createHandler({ authenticate, store, now: () => NOW });
  installFakeClaude(extracted({ title: 'Secret Title Zebra' }));
  const { result: res, output } = await captureConsole(() => handler(post(body())));
  assertEquals(res.status, 500);
  assertFalse(output.includes('Secret Title Zebra'));
  assertFalse(output.includes(JPEG.slice(0, 24)));
});

Deno.test('cleanup: fake client removed', () => {
  setClaudeClientForTests(null);
});
