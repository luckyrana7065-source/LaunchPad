import { assert, assertEquals } from 'jsr:@std/assert@1';
import type { Gateway, GatewayName, NewOrder, Paid, WebhookEvent } from './gateway.ts';
import { createHandler, normalizePhone, type PaymentsStore, type PlanId } from './handler.ts';

const ASHA = 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa';
const RAVI = 'bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb';
const PHONE = '98765 43210';

type Row = { id: string; userId: string; plan: PlanId; amountPaise: number; gateway: GatewayName; orderId: string; paymentId?: string; status: 'created' | 'paid' | 'refunded' };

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
  orderInfo(orderId: string) {
    const row = this.rows.find((r) => r.orderId === orderId);
    return Promise.resolve(row ? { userId: row.userId, gateway: row.gateway } : null);
  }
}

/** A gateway whose orders are paid when the test says so. Webhooks: header x-fake-sig = "ok". */
class FakeGateway implements Gateway {
  orders: NewOrder[] = [];
  paid = new Map<string, Paid>();
  constructor(public name: GatewayName) {}
  createOrder(o: NewOrder) {
    this.orders.push(o);
    return Promise.resolve({ orderId: `${this.name}_${this.orders.length}`, checkout: { session: `s${this.orders.length}` } });
  }
  paidPayment = (orderId: string) => Promise.resolve(this.paid.get(orderId) ?? null);
  ownsWebhook = (h: Headers) => h.get('x-fake-gateway') === this.name;
  readWebhook = (h: Headers, raw: string): Promise<WebhookEvent | null> => Promise.resolve(h.get('x-fake-sig') === 'ok' ? (JSON.parse(raw) as WebhookEvent) : null);
}

function setup(opts: { gateways?: GatewayName[]; active?: GatewayName } = {}) {
  const store = new FakeStore();
  const gateways: Partial<Record<GatewayName, FakeGateway>> = {};
  for (const name of opts.gateways ?? ['cashfree', 'razorpay']) gateways[name] = new FakeGateway(name);
  const handler = createHandler({
    authenticate: (req) => {
      const id = req.headers.get('Authorization')?.replace('Bearer ', '');
      if (id !== ASHA && id !== RAVI) return Promise.reject(Object.assign(new Error('unauthorized'), { status: 401 }));
      return Promise.resolve({ id, email: `${id.slice(0, 4)}@example.com` });
    },
    store,
    gateways,
    active: opts.active ?? 'cashfree',
    log: () => {},
  });
  return { store, gateways, handler, cf: gateways.cashfree!, rzp: gateways.razorpay! };
}

const post = async (handler: (r: Request) => Promise<Response>, body: unknown, user = ASHA) => {
  const res = await handler(new Request('http://localhost/payments', { method: 'POST', headers: { Authorization: `Bearer ${user}` }, body: JSON.stringify(body) }));
  return { status: res.status, json: await res.json() };
};
const hook = async (handler: (r: Request) => Promise<Response>, event: WebhookEvent, opts: { gateway?: GatewayName; sig?: string } = {}) => {
  const res = await handler(
    new Request('http://localhost/payments/webhook', { method: 'POST', headers: { 'x-fake-gateway': opts.gateway ?? 'cashfree', 'x-fake-sig': opts.sig ?? 'ok' }, body: JSON.stringify(event) }),
  );
  return { status: res.status, json: await res.json() };
};
const order = (h: ReturnType<typeof setup>, plan: PlanId = 'pro_monthly', user = ASHA) => post(h.handler, { action: 'order', plan, phone: PHONE }, user);

Deno.test('mobile numbers: 10 digits starting 6–9, with or without +91', () => {
  assertEquals(normalizePhone('98765 43210'), '9876543210');
  assertEquals(normalizePhone('+91 98765-43210'), '9876543210');
  assertEquals(normalizePhone('09876543210'), '9876543210');
  assertEquals(normalizePhone('919876543210'), '9876543210');
  for (const bad of ['12345 67890', '98765', '98765432101', '', null, 9876543210]) assertEquals(normalizePhone(bad), null);
});

Deno.test("an order is made at the plan's price with the active gateway, for the signed-in person", async () => {
  const h = setup();
  const res = await order(h, 'pro_6_months');
  assertEquals(res.status, 200);
  assertEquals(res.json, { session: 's1', gateway: 'cashfree', orderId: 'cashfree_1', amountPaise: 249900, currency: 'INR', email: 'aaaa@example.com' });
  assertEquals(h.store.rows[0].userId, ASHA);
  assertEquals(h.store.rows[0].gateway, 'cashfree');
  assertEquals(h.cf.orders[0].phone, '9876543210');
  assertEquals(h.cf.orders[0].userId, ASHA);
  assertEquals((await post(h.handler, { action: 'order', plan: 'pro_lifetime', phone: PHONE })).status, 400);
  assertEquals((await post(h.handler, { action: 'order', plan: 'pro_monthly', phone: '123' })).json.error, 'bad_phone');
  // PAYMENTS_GATEWAY=razorpay sends new orders there.
  const r = setup({ active: 'razorpay' });
  assertEquals((await order(r)).json.gateway, 'razorpay');
});

Deno.test("no checkout while payments are off or the active gateway isn't set up", async () => {
  const off = setup();
  off.store.on = false;
  assertEquals((await order(off)).json.error, 'payments_off');
  assertEquals((await order(setup({ gateways: ['razorpay'] }))).json.error, 'payments_off');
});

Deno.test('checkouts are limited per hour', async () => {
  const h = setup();
  for (let i = 0; i < 10; i++) await order(h);
  assertEquals((await order(h)).status, 429);
});

Deno.test('a paid order turns Pro on once, however many times it is confirmed', async () => {
  const h = setup();
  const { orderId } = (await order(h)).json;
  assertEquals((await post(h.handler, { action: 'confirm', orderId })).json.error, 'not_paid');
  h.cf.paid.set(orderId, { paymentId: '5114910', amountPaise: 49900 });
  const res = await post(h.handler, { action: 'confirm', orderId });
  assertEquals(res.status, 200);
  assertEquals(res.json, { pro: true, proUntil: '2027-01-25T00:00:00Z' });
  assertEquals((await post(h.handler, { action: 'confirm', orderId })).status, 200);
  // The webhook for the same payment changes nothing more.
  await hook(h.handler, { kind: 'paid', orderId, paid: { paymentId: '5114910', amountPaise: 49900 } });
  assertEquals(h.store.granted, ['5114910']);
});

Deno.test("no Pro for someone else's order, an unknown order, or a different amount", async () => {
  const h = setup();
  const { orderId } = (await order(h)).json;
  h.cf.paid.set(orderId, { paymentId: 'p1', amountPaise: 100 });
  assertEquals((await post(h.handler, { action: 'confirm', orderId }, RAVI)).status, 404);
  assertEquals((await post(h.handler, { action: 'confirm', orderId: 'cashfree_99' })).status, 404);
  assertEquals((await post(h.handler, { action: 'confirm', orderId: 'bad id!' })).status, 400);
  assertEquals((await post(h.handler, { action: 'confirm', orderId })).json.error, 'bad_amount');
  assertEquals(h.store.granted, []);
});

Deno.test('an order is confirmed with the gateway that made it, even after a switch or with new orders off', async () => {
  const h = setup();
  const { orderId } = (await order(h)).json;
  h.cf.paid.set(orderId, { paymentId: 'p1', amountPaise: 49900 });
  h.store.on = false;
  // The same orders, read by a function now set to Razorpay for new orders.
  const switched = createHandler({ authenticate: () => Promise.resolve({ id: ASHA, email: null }), store: h.store, gateways: h.gateways, active: 'razorpay', log: () => {} });
  assertEquals((await post(switched, { action: 'confirm', orderId })).status, 200);
  assertEquals(h.store.granted, ['p1']);
});

Deno.test('the webhook gives Pro to someone who closed the page, and takes it back on a full refund', async () => {
  const h = setup();
  const { orderId } = (await order(h)).json;
  assertEquals((await hook(h.handler, { kind: 'paid', orderId, paid: { paymentId: 'p7', amountPaise: 49900 } })).status, 200);
  assertEquals(h.store.granted, ['p7']);
  await hook(h.handler, { kind: 'refunded', paymentId: 'p7', amountPaise: 49900 });
  assertEquals(h.store.refunds, ['p7']);
  // Events it doesn't use are answered too, so the gateway stops sending them.
  assertEquals((await hook(h.handler, { kind: 'ignored', type: 'PAYMENT_FAILED_WEBHOOK' })).status, 200);
  // Razorpay's webhooks still work for its orders.
  assertEquals((await hook(h.handler, { kind: 'ignored', type: 'payment.failed' }, { gateway: 'razorpay' })).status, 200);
});

Deno.test('an unsigned, wrongly signed or unknown webhook changes nothing', async () => {
  const h = setup();
  const { orderId } = (await order(h)).json;
  const paid: WebhookEvent = { kind: 'paid', orderId, paid: { paymentId: 'p1', amountPaise: 49900 } };
  assertEquals((await hook(h.handler, paid, { sig: 'forged' })).status, 401);
  const res = await h.handler(new Request('http://localhost/payments/webhook', { method: 'POST', body: JSON.stringify(paid) }));
  assertEquals(res.status, 401);
  assertEquals(h.store.granted, []);
  assert(h.store.rows.every((r) => r.status === 'created'));
});
