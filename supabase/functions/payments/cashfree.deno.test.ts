import { assertEquals, assertRejects } from 'jsr:@std/assert@1';
import { CASHFREE_API_VERSION, cashfreeFromEnv, cashfreeOrderId } from './cashfree.ts';

const env = (vars: Record<string, string>) => (name: string) => vars[name];
const SECRETS = {
  CASHFREE_APP_ID: 'TEST10123456789',
  CASHFREE_SECRET_KEY: 'cf_test_secret_0123456789',
  CASHFREE_ENV: 'sandbox',
  SUPABASE_URL: 'https://trtxyknaszhrzqatddcr.supabase.co',
};
const ORDER = { id: '5f0c2a1e-0b7d-4c8e-9a51-3f2d7c6b1a90', amountPaise: 49900, plan: 'pro_monthly', userId: 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa', email: 'asha@example.com', phone: '9876543210' };

function fakeApi(routes: Record<string, unknown>, status = 200) {
  const calls: { url: string; init: RequestInit }[] = [];
  const fetcher = (async (url: string, init: RequestInit) => {
    calls.push({ url, init });
    const path = url.replace(/^https:\/\/[^/]+\/pg/, '');
    return path in routes ? Response.json(routes[path], { status }) : Response.json({ code: 'order_not_found', message: 'quotes what was sent' }, { status: 404 });
  }) as typeof fetch;
  return { calls, fetcher };
}

Deno.test('off until every secret is set', () => {
  assertEquals(cashfreeFromEnv(env({})), null);
  assertEquals(cashfreeFromEnv(env({ ...SECRETS, CASHFREE_ENV: 'live' })), null);
  assertEquals(cashfreeFromEnv(env({ ...SECRETS, CASHFREE_SECRET_KEY: 'short' })), null);
});

Deno.test("order ids are ours, in Cashfree's allowed characters", () => {
  assertEquals(cashfreeOrderId(ORDER.id), 'ns_5f0c2a1e0b7d4c8e9a513f2d7c6b1a90');
});

Deno.test('an order is made in rupees with the keys in headers; the browser gets only the session', async () => {
  const id = cashfreeOrderId(ORDER.id);
  const api = fakeApi({ '/orders': { cf_order_id: '2149460581', order_id: id, order_status: 'ACTIVE', payment_session_id: 'session_abc' } });
  const gateway = cashfreeFromEnv(env(SECRETS), api.fetcher)!;
  assertEquals(await gateway.createOrder(ORDER), { orderId: id, checkout: { paymentSessionId: 'session_abc', mode: 'sandbox' } });
  const call = api.calls[0];
  assertEquals(call.url, 'https://sandbox.cashfree.com/pg/orders');
  const h = call.init.headers as Record<string, string>;
  assertEquals([h['x-client-id'], h['x-client-secret'], h['x-api-version'], h['x-idempotency-key']], ['TEST10123456789', 'cf_test_secret_0123456789', CASHFREE_API_VERSION, ORDER.id]);
  assertEquals(JSON.parse(String(call.init.body)), {
    order_id: id,
    order_amount: 499,
    order_currency: 'INR',
    customer_details: { customer_id: ORDER.userId, customer_phone: '9876543210', customer_email: 'asha@example.com' },
    order_meta: { return_url: `https://naukriswitch.com/pro/?order=${id}`, notify_url: 'https://trtxyknaszhrzqatddcr.supabase.co/functions/v1/payments/webhook' },
    order_note: 'NaukriSwitch pro_monthly',
    order_tags: { plan: 'pro_monthly', payment: ORDER.id },
  });
  // Production keys go to production.
  const live = fakeApi({ '/orders': { payment_session_id: 's' } });
  await cashfreeFromEnv(env({ ...SECRETS, CASHFREE_ENV: 'production' }), live.fetcher)!.createOrder(ORDER);
  assertEquals(live.calls[0].url, 'https://api.cashfree.com/pg/orders');
});

Deno.test("an order counts as paid only when Cashfree's server says so", async () => {
  const paid = fakeApi({
    '/orders/ns_1': { order_id: 'ns_1', order_status: 'PAID', order_amount: 499 },
    '/orders/ns_1/payments': [
      { cf_payment_id: 91111, payment_status: 'FAILED', payment_amount: 499 },
      { cf_payment_id: 91112, payment_status: 'SUCCESS', payment_amount: 499.0 },
    ],
  });
  assertEquals(await cashfreeFromEnv(env(SECRETS), paid.fetcher)!.paidPayment('ns_1', {}), { paymentId: '91112', amountPaise: 49900 });
  const active = fakeApi({ '/orders/ns_2': { order_id: 'ns_2', order_status: 'ACTIVE' } });
  assertEquals(await cashfreeFromEnv(env(SECRETS), active.fetcher)!.paidPayment('ns_2', {}), null);
  assertEquals(active.calls.length, 1);
  const err = await assertRejects(() => cashfreeFromEnv(env(SECRETS), active.fetcher)!.paidPayment('ns_unknown', {}));
  assertEquals((err as Error).message, 'payments_unavailable');
});

Deno.test('webhooks: signature is base64 HMAC-SHA256 of timestamp + raw body with the secret key', async () => {
  const gateway = cashfreeFromEnv(env(SECRETS))!;
  // Made with Node's crypto, independently of this code.
  const raw = '{"type":"PAYMENT_SUCCESS_WEBHOOK"}';
  const headers = new Headers({ 'x-webhook-signature': 'I/GmZJV0dFbO3/OyoCoEqLZbLMd2hbW3Un+DK3687mY=', 'x-webhook-timestamp': '1735123456789' });
  assertEquals(gateway.ownsWebhook(headers), true);
  assertEquals(gateway.ownsWebhook(new Headers({ 'x-razorpay-signature': 'x' })), false);
  assertEquals(await gateway.readWebhook(headers, raw), { kind: 'ignored', type: 'PAYMENT_SUCCESS_WEBHOOK' });
  assertEquals(await gateway.readWebhook(headers, raw.replace('}', ' }')), null);
  assertEquals(await gateway.readWebhook(new Headers({ 'x-webhook-signature': 'I/GmZJV0dFbO3/OyoCoEqLZbLMd2hbW3Un+DK3687mY=', 'x-webhook-timestamp': '1735123456780' }), raw), null);
});

Deno.test('webhook events: a successful payment and a successful refund', async () => {
  const { hmac } = await import('./gateway.ts');
  const gateway = cashfreeFromEnv(env(SECRETS))!;
  const signed = async (body: unknown) => {
    const raw = JSON.stringify(body);
    return [new Headers({ 'x-webhook-signature': await hmac(SECRETS.CASHFREE_SECRET_KEY, `1700${raw}`, 'base64'), 'x-webhook-timestamp': '1700' }), raw] as const;
  };
  const success = {
    type: 'PAYMENT_SUCCESS_WEBHOOK',
    event_time: '2026-12-26T10:00:00+05:30',
    data: { order: { order_id: 'ns_1', order_amount: 499 }, payment: { cf_payment_id: 5114910, payment_status: 'SUCCESS', payment_amount: 499 } },
  };
  assertEquals(await gateway.readWebhook(...(await signed(success))), { kind: 'paid', orderId: 'ns_1', paid: { paymentId: '5114910', amountPaise: 49900 } });
  const failed = { ...success, type: 'PAYMENT_FAILED_WEBHOOK', data: { ...success.data, payment: { ...success.data.payment, payment_status: 'FAILED' } } };
  assertEquals(await gateway.readWebhook(...(await signed(failed))), { kind: 'ignored', type: 'PAYMENT_FAILED_WEBHOOK' });
  const refund = { type: 'REFUND_STATUS_WEBHOOK', data: { refund: { cf_payment_id: 5114910, cf_refund_id: '1553', order_id: 'ns_1', refund_amount: 499, refund_status: 'SUCCESS' } } };
  assertEquals(await gateway.readWebhook(...(await signed(refund))), { kind: 'refunded', paymentId: '5114910', amountPaise: 49900 });
  const pending = { ...refund, data: { refund: { ...refund.data.refund, refund_status: 'PENDING' } } };
  assertEquals(await gateway.readWebhook(...(await signed(pending))), { kind: 'ignored', type: 'REFUND_STATUS_WEBHOOK' });
});
