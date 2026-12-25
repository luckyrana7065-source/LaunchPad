import { assert, assertEquals } from 'jsr:@std/assert@1';
import { createHandler, type PaymentsStore, type PlanId } from './handler.ts';
import type { Gateway, GatewayPayment } from './razorpay.ts';

const ASHA = 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa';
const RAVI = 'bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb';

type Row = { id: string; userId: string; plan: PlanId; amountPaise: number; orderId: string; paymentId?: string; status: 'created' | 'paid' | 'refunded' };

class FakeStore implements PaymentsStore {
  on = true;
  rows: Row[] = [];
  granted: string[] = [];
  refunds: string[] = [];
  paymentsOn = () => Promise.resolve(this.on);
  priceInr = (plan: PlanId) => Promise.resolve(plan === 'pro_monthly' ? 499 : 2499);
  ordersInLastHour = (userId: string) => Promise.resolve(this.rows.filter((r) => r.userId === userId).length);
  saveOrder(row: Omit<Row, 'status'>) {
    this.rows.push({ ...row, status: 'created' });
    return Promise.resolve();
  }
  recordPayment(orderId: string, paymentId: string, amountPaise: number) {
    const row = this.rows.find((r) => r.orderId === orderId);
    if (!row || row.amountPaise !== amountPaise) return Promise.resolve(null);
    if (row.status === 'created') {
      Object.assign(row, { status: 'paid', paymentId });
      this.granted.push(paymentId);
    }
    return Promise.resolve('2027-01-25T00:00:00Z');
  }
  recordRefund(paymentId: string) {
    this.refunds.push(paymentId);
    return Promise.resolve();
  }
  orderOwner = (orderId: string) => Promise.resolve(this.rows.find((r) => r.orderId === orderId)?.userId ?? null);
}

class FakeGateway implements Gateway {
  keyId = 'rzp_test_abc';
  orders = 0;
  payments = new Map<string, GatewayPayment>();
  captured: string[] = [];
  createOrder() {
    return Promise.resolve({ orderId: `order_${++this.orders}` });
  }
  fetchPayment = (id: string) => Promise.resolve(this.payments.get(id)!);
  capture(id: string) {
    this.captured.push(id);
    const p = { ...this.payments.get(id)!, status: 'captured' };
    this.payments.set(id, p);
    return Promise.resolve(p);
  }
  checkoutSignatureOk = (orderId: string, paymentId: string, signature: string) => Promise.resolve(signature === `sig:${orderId}|${paymentId}`);
  webhookSignatureOk = (raw: string, signature: string) => Promise.resolve(signature === `whsig:${raw.length}`);
}

function setup(opts: { gateway?: boolean } = {}) {
  const store = new FakeStore();
  const gateway = new FakeGateway();
  const handler = createHandler({
    authenticate: (req) => {
      const id = req.headers.get('Authorization')?.replace('Bearer ', '');
      if (id !== ASHA && id !== RAVI) return Promise.reject(Object.assign(new Error('unauthorized'), { status: 401 }));
      return Promise.resolve({ id, email: `${id.slice(0, 4)}@example.com` });
    },
    store,
    gateway: opts.gateway === false ? null : gateway,
    log: () => {},
  });
  return { store, gateway, handler };
}

const post = async (handler: (r: Request) => Promise<Response>, body: unknown, user = ASHA) => {
  const res = await handler(new Request('http://localhost/payments', { method: 'POST', headers: { Authorization: `Bearer ${user}` }, body: JSON.stringify(body) }));
  return { status: res.status, json: await res.json() };
};
const hook = async (handler: (r: Request) => Promise<Response>, event: unknown, signature?: string) => {
  const raw = JSON.stringify(event);
  const res = await handler(new Request('http://localhost/payments/webhook', { method: 'POST', headers: { 'x-razorpay-signature': signature ?? `whsig:${raw.length}` }, body: raw }));
  return { status: res.status, json: await res.json() };
};

async function paidOrder(h: ReturnType<typeof setup>, plan: PlanId = 'pro_monthly', status = 'captured') {
  const order = await post(h.handler, { action: 'order', plan });
  const paymentId = `pay_${order.json.orderId.slice(6)}`;
  h.gateway.payments.set(paymentId, { id: paymentId, orderId: order.json.orderId, amountPaise: order.json.amountPaise, status });
  return { orderId: order.json.orderId as string, paymentId, signature: `sig:${order.json.orderId}|${paymentId}` };
}

Deno.test('an order is made at the plan\'s price, for the signed-in person', async () => {
  const { handler, store } = setup();
  const res = await post(handler, { action: 'order', plan: 'pro_6_months' });
  assertEquals(res.status, 200);
  assertEquals(res.json, { orderId: 'order_1', amountPaise: 249900, currency: 'INR', keyId: 'rzp_test_abc', email: 'aaaa@example.com' });
  assertEquals(store.rows[0].userId, ASHA);
  assertEquals((await post(handler, { action: 'order', plan: 'pro_lifetime' })).status, 400);
});

Deno.test('no checkout while payments are off or the gateway isn\'t set up', async () => {
  const off = setup();
  off.store.on = false;
  assertEquals((await post(off.handler, { action: 'order', plan: 'pro_monthly' })).json.error, 'payments_off');
  assertEquals((await post(setup({ gateway: false }).handler, { action: 'order', plan: 'pro_monthly' })).json.error, 'payments_off');
});

Deno.test('checkouts are limited per hour', async () => {
  const { handler } = setup();
  for (let i = 0; i < 10; i++) await post(handler, { action: 'order', plan: 'pro_monthly' });
  const res = await post(handler, { action: 'order', plan: 'pro_monthly' });
  assertEquals(res.status, 429);
});

Deno.test('a paid checkout turns Pro on once, however many times it is confirmed', async () => {
  const h = setup();
  const paid = await paidOrder(h);
  const res = await post(h.handler, { action: 'confirm', ...paid });
  assertEquals(res.status, 200);
  assertEquals(res.json, { pro: true, proUntil: '2027-01-25T00:00:00Z' });
  assertEquals((await post(h.handler, { action: 'confirm', ...paid })).status, 200);
  // The webhook for the same payment changes nothing more.
  await hook(h.handler, { event: 'payment.captured', payload: { payment: { entity: { id: paid.paymentId, order_id: paid.orderId, amount: 49900, status: 'captured' } } } });
  assertEquals(h.store.granted, [paid.paymentId]);
});

Deno.test('a payment only authorized is captured before Pro is given', async () => {
  const h = setup();
  const paid = await paidOrder(h, 'pro_monthly', 'authorized');
  assertEquals((await post(h.handler, { action: 'confirm', ...paid })).status, 200);
  assertEquals(h.gateway.captured, [paid.paymentId]);
});

Deno.test('no Pro without the gateway\'s signature, a payment, or for someone else\'s order', async () => {
  const h = setup();
  const paid = await paidOrder(h);
  assertEquals((await post(h.handler, { action: 'confirm', ...paid, signature: 'forged' })).json.error, 'bad_signature');
  assertEquals((await post(h.handler, { action: 'confirm', ...paid }, RAVI)).status, 404);
  const failed = await paidOrder(h, 'pro_monthly', 'failed');
  assertEquals((await post(h.handler, { action: 'confirm', ...failed })).json.error, 'not_paid');
  // A payment made for another order can't be replayed against this one.
  const other = await paidOrder(h);
  assertEquals((await post(h.handler, { action: 'confirm', orderId: other.orderId, paymentId: paid.paymentId, signature: `sig:${other.orderId}|${paid.paymentId}` })).json.error, 'bad_signature');
  assertEquals((await post(h.handler, { action: 'confirm', orderId: 'x', paymentId: 'y', signature: 'z' })).status, 400);
  assertEquals(h.store.granted, []);
});

Deno.test('the webhook gives Pro to someone who closed the page, and takes it back on a full refund', async () => {
  const h = setup();
  const paid = await paidOrder(h);
  const captured = { event: 'payment.captured', payload: { payment: { entity: { id: paid.paymentId, order_id: paid.orderId, amount: 49900, status: 'captured' } } } };
  const res = await hook(h.handler, captured);
  assertEquals(res.status, 200);
  assertEquals(h.store.granted, [paid.paymentId]);
  await hook(h.handler, { event: 'refund.processed', payload: { refund: { entity: { payment_id: paid.paymentId, amount: 49900 } } } });
  assertEquals(h.store.refunds, [paid.paymentId]);
  // Events it doesn't use are answered too, so the gateway stops sending them.
  assertEquals((await hook(h.handler, { event: 'payment.failed', payload: {} })).status, 200);
});

Deno.test('an unsigned or wrongly signed webhook changes nothing', async () => {
  const h = setup();
  const paid = await paidOrder(h);
  const res = await hook(h.handler, { event: 'payment.captured', payload: { payment: { entity: { id: paid.paymentId, order_id: paid.orderId, amount: 49900, status: 'captured' } } } }, 'forged');
  assertEquals(res.status, 401);
  assertEquals(h.store.granted, []);
  assert(h.store.rows.every((r) => r.status === 'created'));
});
