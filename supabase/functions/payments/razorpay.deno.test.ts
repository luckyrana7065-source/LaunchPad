import { assertEquals, assertRejects } from 'jsr:@std/assert@1';
import { hmac } from './gateway.ts';
import { razorpayFromEnv } from './razorpay.ts';

const env = (vars: Record<string, string>) => (name: string) => vars[name];
const SECRETS = { RAZORPAY_KEY_ID: 'rzp_test_abc123', RAZORPAY_KEY_SECRET: 'test_key_secret', RAZORPAY_WEBHOOK_SECRET: 'whsec_0123456789abcdef' };
const SIG = '34e54fc403561b4f9bd4df51fe30b7c8f9d614d823e82a8e4389a8669f5af0b2'; // order_IluGWxBm9U8zJ8|pay_IH4NVgf4Dreq1l

function fakeApi(payments: Record<string, Record<string, unknown>>) {
  const calls: { url: string; init: RequestInit }[] = [];
  const fetcher = (async (url: string, init: RequestInit) => {
    calls.push({ url, init });
    if (url.endsWith('/orders')) return Response.json({ id: 'order_123', amount: 49900, status: 'created' });
    const capture = url.match(/payments\/(\w+)\/capture$/);
    if (capture) return Response.json({ ...payments[capture[1]], status: 'captured' });
    const id = url.match(/payments\/(\w+)$/)?.[1] ?? '';
    return payments[id] ? Response.json(payments[id]) : Response.json({ error: { code: 'BAD_REQUEST_ERROR', description: 'quotes what was sent' } }, { status: 400 });
  }) as typeof fetch;
  return { calls, fetcher };
}

Deno.test('signatures are HMAC-SHA256 in hex, as the gateway makes them', async () => {
  assertEquals(await hmac('test_key_secret', 'order_IluGWxBm9U8zJ8|pay_IH4NVgf4Dreq1l', 'hex'), SIG);
  const gateway = razorpayFromEnv(env(SECRETS))!;
  const body = '{"event":"payment.captured"}';
  const ok = new Headers({ 'x-razorpay-signature': '9d154107592b7c11af1400135f60981f6b60d761ada35d8c6753df1d86d54784' });
  assertEquals(await gateway.readWebhook(ok, body), { kind: 'ignored', type: 'payment.captured' });
  assertEquals(await gateway.readWebhook(ok, body.replace('}', ' }')), null);
});

Deno.test('off until every secret is set', () => {
  assertEquals(razorpayFromEnv(env({})), null);
  assertEquals(razorpayFromEnv(env({ ...SECRETS, RAZORPAY_KEY_ID: 'abc' })), null);
  assertEquals(razorpayFromEnv(env({ ...SECRETS, RAZORPAY_WEBHOOK_SECRET: 'short' })), null);
});

Deno.test('orders are made in paise with the key; the checkout gets the public key only', async () => {
  const api = fakeApi({});
  const gateway = razorpayFromEnv(env(SECRETS), api.fetcher)!;
  const made = await gateway.createOrder({ id: 'r1', amountPaise: 49900, plan: 'pro_monthly', userId: 'u1', email: null, phone: '9876543210' });
  assertEquals(made, { orderId: 'order_123', checkout: { keyId: 'rzp_test_abc123', phone: '9876543210' } });
  assertEquals(api.calls[0].url, 'https://api.razorpay.com/v1/orders');
  assertEquals((api.calls[0].init.headers as Record<string, string>).Authorization, `Basic ${btoa('rzp_test_abc123:test_key_secret')}`);
  assertEquals(JSON.parse(String(api.calls[0].init.body)), { amount: 49900, currency: 'INR', receipt: 'r1', notes: { plan: 'pro_monthly', payment: 'r1' } });
});

Deno.test('a payment counts only with its signature, for its own order, once captured', async () => {
  const api = fakeApi({
    pay_IH4NVgf4Dreq1l: { id: 'pay_IH4NVgf4Dreq1l', order_id: 'order_IluGWxBm9U8zJ8', amount: 49900, status: 'authorized' },
  });
  const gateway = razorpayFromEnv(env(SECRETS), api.fetcher)!;
  const proof = { paymentId: 'pay_IH4NVgf4Dreq1l', signature: SIG };
  // Only authorized: captured first.
  assertEquals(await gateway.paidPayment('order_IluGWxBm9U8zJ8', proof), { paymentId: 'pay_IH4NVgf4Dreq1l', amountPaise: 49900 });
  assertEquals(api.calls.some((c) => c.url.endsWith('/capture')), true);
  const forged = await assertRejects(() => gateway.paidPayment('order_IluGWxBm9U8zJ8', { ...proof, signature: 'f'.repeat(64) }));
  assertEquals((forged as Error).message, 'bad_signature');
  const malformed = await assertRejects(() => gateway.paidPayment('order_IluGWxBm9U8zJ8', { paymentId: 'x' }));
  assertEquals((malformed as Error).message, 'bad_request');
});

Deno.test('gateway errors stay vague', async () => {
  const api = fakeApi({});
  const gateway = razorpayFromEnv(env(SECRETS), api.fetcher)!;
  const sig = await hmac('test_key_secret', 'order_1|pay_unknown', 'hex');
  const err = await assertRejects(() => gateway.paidPayment('order_1', { paymentId: 'pay_unknown', signature: sig }));
  assertEquals((err as Error).message, 'payments_unavailable');
});
