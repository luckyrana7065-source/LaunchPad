import { assert, assertEquals, assertFalse, assertRejects } from 'jsr:@std/assert@1';
import { hmacHex, razorpayFromEnv } from './razorpay.ts';

const env = (vars: Record<string, string>) => (name: string) => vars[name];
const SECRETS = { RAZORPAY_KEY_ID: 'rzp_test_abc123', RAZORPAY_KEY_SECRET: 'test_key_secret', RAZORPAY_WEBHOOK_SECRET: 'whsec_0123456789abcdef' };

Deno.test('signatures are HMAC-SHA256 in hex, as the gateway makes them', async () => {
  assertEquals(await hmacHex('test_key_secret', 'order_IluGWxBm9U8zJ8|pay_IH4NVgf4Dreq1l'), '34e54fc403561b4f9bd4df51fe30b7c8f9d614d823e82a8e4389a8669f5af0b2');
  const gateway = razorpayFromEnv(env(SECRETS))!;
  assert(await gateway.checkoutSignatureOk('order_IluGWxBm9U8zJ8', 'pay_IH4NVgf4Dreq1l', '34e54fc403561b4f9bd4df51fe30b7c8f9d614d823e82a8e4389a8669f5af0b2'));
  assertFalse(await gateway.checkoutSignatureOk('order_IluGWxBm9U8zJ8', 'pay_other', '34e54fc403561b4f9bd4df51fe30b7c8f9d614d823e82a8e4389a8669f5af0b2'));
  assert(await gateway.webhookSignatureOk('{"event":"payment.captured"}', '9d154107592b7c11af1400135f60981f6b60d761ada35d8c6753df1d86d54784'));
  assertFalse(await gateway.webhookSignatureOk('{"event":"payment.captured" }', '9d154107592b7c11af1400135f60981f6b60d761ada35d8c6753df1d86d54784'));
});

Deno.test('off until every secret is set', () => {
  assertEquals(razorpayFromEnv(env({})), null);
  assertEquals(razorpayFromEnv(env({ ...SECRETS, RAZORPAY_KEY_ID: 'abc' })), null);
  assertEquals(razorpayFromEnv(env({ ...SECRETS, RAZORPAY_WEBHOOK_SECRET: 'short' })), null);
});

Deno.test('orders are made in rupees (paise) with the key, and gateway errors stay vague', async () => {
  const calls: { url: string; init: RequestInit }[] = [];
  const fake = (async (url: string, init: RequestInit) => {
    calls.push({ url, init });
    return url.endsWith('/orders') ? Response.json({ id: 'order_123', amount: 49900, status: 'created' }) : Response.json({ error: { code: 'BAD_REQUEST_ERROR', description: 'quotes what was sent' } }, { status: 400 });
  }) as typeof fetch;
  const gateway = razorpayFromEnv(env(SECRETS), fake)!;
  assertEquals(await gateway.createOrder(49900, 'r1', { plan: 'pro_monthly' }), { orderId: 'order_123' });
  assertEquals(calls[0].url, 'https://api.razorpay.com/v1/orders');
  assertEquals((calls[0].init.headers as Record<string, string>).Authorization, `Basic ${btoa('rzp_test_abc123:test_key_secret')}`);
  assertEquals(JSON.parse(String(calls[0].init.body)), { amount: 49900, currency: 'INR', receipt: 'r1', notes: { plan: 'pro_monthly' } });
  const err = await assertRejects(() => gateway.fetchPayment('pay_1'));
  assertEquals((err as Error).message, 'payments_unavailable');
});
