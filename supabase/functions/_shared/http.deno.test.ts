// Who is asking: checked from the token's own signature, so the auth server isn't asked on every
// request. The auth server here is a small local one that counts what it is asked.
import { assertEquals, assertRejects } from 'jsr:@std/assert@1';
import { createClient } from 'npm:@supabase/supabase-js@2';
import { errorResponse, HttpError, requireFreshUser, requireUser } from './http.ts';

const USER = '11111111-1111-4111-8111-111111111111';
const b64 = (v: Uint8Array | string) => btoa(String.fromCharCode(...(typeof v === 'string' ? new TextEncoder().encode(v) : v))).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
const inAnHour = () => Math.floor(Date.now() / 1000) + 3600;

async function signingKey(kid: string) {
  const pair = await crypto.subtle.generateKey({ name: 'ECDSA', namedCurve: 'P-256' }, true, ['sign', 'verify']);
  const jwk = { ...(await crypto.subtle.exportKey('jwk', pair.publicKey)), kid, alg: 'ES256', use: 'sig', key_ops: ['verify'] };
  const sign = async (claims: Record<string, unknown>) => {
    const body = `${b64(JSON.stringify({ alg: 'ES256', typ: 'JWT', kid }))}.${b64(JSON.stringify(claims))}`;
    const sig = await crypto.subtle.sign({ name: 'ECDSA', hash: 'SHA-256' }, pair.privateKey, new TextEncoder().encode(body));
    return `${body}.${b64(new Uint8Array(sig))}`;
  };
  return { jwk, sign };
}

/** An auth server with these public keys; `/user` answers `userStatus`. */
function authServer(keys: unknown[], userStatus = 200) {
  const asked: string[] = [];
  const server = Deno.serve({ port: 0, hostname: '127.0.0.1', onListen: () => {} }, (req) => {
    const path = new URL(req.url).pathname;
    asked.push(path);
    if (path.endsWith('/jwks.json')) return Response.json({ keys });
    if (userStatus !== 200) return Response.json({ message: 'no' }, { status: userStatus });
    return Response.json({ id: USER, aud: 'authenticated', email: 'asha@example.com' });
  });
  const admin = createClient(`http://127.0.0.1:${server.addr.port}`, 'service-key', { auth: { persistSession: false, autoRefreshToken: false } });
  return { admin, asked, stop: () => server.shutdown() };
}
const withToken = (token?: string) => new Request('http://x', { headers: token ? { Authorization: `Bearer ${token}` } : {} });
const code = async (p: Promise<unknown>) => {
  const err = await assertRejects(() => p, HttpError);
  return [err.status, err.code, err.retryAfter];
};

Deno.test('a signed token is checked here: 50 requests ask the auth server for its public keys once', async () => {
  const key = await signingKey('k1');
  const { admin, asked, stop } = authServer([key.jwk]);
  const token = await key.sign({ sub: USER, role: 'authenticated', exp: inAnHour() });
  try {
    for (let i = 0; i < 50; i++) assertEquals(await requireUser(withToken(token), admin), { id: USER });
    assertEquals(asked, ['/auth/v1/.well-known/jwks.json']);
  } finally {
    await stop();
  }
});

Deno.test('a forged, expired, keyless or missing token is refused', async () => {
  const key = await signingKey('k2');
  const forger = await signingKey('k2');
  const { admin, stop } = authServer([key.jwk]);
  const refused = [401, 'unauthorized', undefined];
  try {
    assertEquals(await code(requireUser(withToken(await forger.sign({ sub: USER, role: 'authenticated', exp: inAnHour() })), admin)), refused);
    assertEquals(await code(requireUser(withToken(await key.sign({ sub: USER, role: 'authenticated', exp: 1_700_000_000 })), admin)), refused);
    // The project's own keys carry a role and nobody's id.
    assertEquals(await code(requireUser(withToken(await key.sign({ role: 'anon', exp: inAnHour() })), admin)), refused);
    assertEquals(await code(requireUser(withToken(await key.sign({ sub: USER, role: 'service_role', exp: inAnHour() })), admin)), refused);
    assertEquals(await code(requireUser(withToken('not-a-token'), admin)), refused);
    assertEquals(await code(requireUser(withToken(), admin)), refused);
  } finally {
    await stop();
  }
});

Deno.test('a project still on the shared secret asks the auth server, as before', async () => {
  const old = `${b64(JSON.stringify({ alg: 'HS256', typ: 'JWT' }))}.${b64(JSON.stringify({ sub: USER, role: 'authenticated', exp: inAnHour() }))}.${b64('sig')}`;
  const ok = authServer([]);
  const no = authServer([], 403);
  try {
    assertEquals(await requireUser(withToken(old), ok.admin), { id: USER });
    assertEquals(ok.asked, ['/auth/v1/user']);
    assertEquals(await code(requireUser(withToken(old), no.admin)), [401, 'unauthorized', undefined]);
  } finally {
    await ok.stop();
    await no.stop();
  }
});

Deno.test('an auth server that is down is not the person\'s fault: no sign-out, try again', async () => {
  const key = await signingKey('k3');
  const { admin, stop } = authServer([], 503);
  try {
    assertEquals(await code(requireFreshUser(withToken(await key.sign({ sub: USER, role: 'authenticated', exp: inAnHour() })), admin)), [503, 'internal_error', 5]);
  } finally {
    await stop();
  }
});

Deno.test('steps that can\'t be undone ask the auth server every time', async () => {
  const key = await signingKey('k4');
  const { admin, asked, stop } = authServer([key.jwk]);
  const token = await key.sign({ sub: USER, role: 'authenticated', exp: inAnHour() });
  try {
    assertEquals((await requireFreshUser(withToken(token), admin)).email, 'asha@example.com');
    assertEquals((await requireFreshUser(withToken(token), admin)).id, USER);
    assertEquals(asked, ['/auth/v1/user', '/auth/v1/user']);
  } finally {
    await stop();
  }
});

Deno.test('when to try again travels with the answer, and web pages may read it', async () => {
  const busy = errorResponse(new HttpError(503, 'ai_unavailable', 19.2));
  assertEquals([busy.status, busy.headers.get('Retry-After'), busy.headers.get('Access-Control-Expose-Headers')], [503, '20', 'Retry-After']);
  assertEquals(await busy.json(), { error: 'ai_unavailable' });
  assertEquals(errorResponse(new HttpError(400, 'bad_request')).headers.get('Retry-After'), null);
});
