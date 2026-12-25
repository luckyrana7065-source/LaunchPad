// Pro passes bought on naukriswitch.com/pro. docs/payments.md has the setup and the flow:
//   1. { action: 'order', plan }       signed in: makes a gateway order for the plan's price.
//   2. the gateway's checkout runs in the browser and returns a payment id and a signature.
//   3. { action: 'confirm', ... }      signed in: checks the signature and the payment, turns Pro on.
//   4. POST …/payments/webhook          the gateway, signed: the same for a person who closed the page,
//                                       and full refunds (Pro given by that payment is taken back).
// Pro is only ever turned on by record_payment, after the gateway's own signature checks out.
import { errorResponse, HttpError, json, preflight, readJsonBody } from '../_shared/http.ts';
import type { Gateway } from './razorpay.ts';

export const PLANS = ['pro_monthly', 'pro_6_months'] as const;
export type PlanId = (typeof PLANS)[number];

/** A person can start this many checkouts an hour (each makes a gateway order). */
export const ORDERS_PER_HOUR = 10;
const MAX_WEBHOOK_BYTES = 64 * 1024;

export interface PaymentsStore {
  /** The web_payments flag. */
  paymentsOn(): Promise<boolean>;
  /** The plan's price in rupees, from public.plans. */
  priceInr(plan: PlanId): Promise<number>;
  ordersInLastHour(userId: string): Promise<number>;
  /** A checkout: a payments row in 'created'. */
  saveOrder(row: { id: string; userId: string; plan: PlanId; amountPaise: number; orderId: string }): Promise<void>;
  /** public.record_payment: the Pro end date, or null when the order or amount isn't ours. */
  recordPayment(orderId: string, paymentId: string, amountPaise: number): Promise<string | null>;
  recordRefund(paymentId: string, amountPaise: number): Promise<void>;
  /** Whose order this is (null when unknown). */
  orderOwner(orderId: string): Promise<string | null>;
}

export type Deps = {
  authenticate: (req: Request) => Promise<{ id: string; email: string | null }>;
  store: PaymentsStore;
  /** Null while the gateway's secrets aren't set. */
  gateway: Gateway | null;
  log?: (entry: Record<string, string | number | boolean | null>) => void;
};

const isId = (v: unknown, prefix: string): v is string => typeof v === 'string' && v.length <= 64 && new RegExp(`^${prefix}_[A-Za-z0-9]+$`).test(v);

export function createHandler(deps: Deps): (req: Request) => Promise<Response> {
  const log = deps.log ?? ((e) => console.log(JSON.stringify(e)));

  return async (req) => {
    const pre = preflight(req);
    if (pre) return pre;
    if (req.method !== 'POST') return json({ error: 'bad_request' }, 405);
    const entry: Record<string, string | number | boolean | null> = { fn: 'payments', status: 0 };
    let response: Response;
    try {
      if (new URL(req.url).pathname.replace(/\/+$/, '').endsWith('/webhook')) {
        entry.action = 'webhook';
        response = await webhook(req, entry);
      } else {
        const gateway = await ready();
        const user = await deps.authenticate(req);
        const body = (await readJsonBody(req, 2048)) as Record<string, unknown> | null;
        entry.action = String(body?.action);
        if (body?.action === 'order') response = await order(gateway, user, body.plan);
        else if (body?.action === 'confirm') response = await confirm(gateway, user.id, body);
        else throw new HttpError(400, 'bad_request');
      }
    } catch (err) {
      response = errorResponse(err);
      if (err instanceof HttpError) entry.error = err.code;
    }
    entry.status = response.status;
    log(entry);
    return response;
  };

  async function ready(): Promise<Gateway> {
    if (!deps.gateway || !(await deps.store.paymentsOn())) throw new HttpError(503, 'payments_off');
    return deps.gateway;
  }

  async function order(gateway: Gateway, user: { id: string; email: string | null }, plan: unknown): Promise<Response> {
    if (!PLANS.includes(plan as PlanId)) throw new HttpError(400, 'bad_request');
    if ((await deps.store.ordersInLastHour(user.id)) >= ORDERS_PER_HOUR) throw new HttpError(429, 'too_many_orders', 600);
    const amountPaise = (await deps.store.priceInr(plan as PlanId)) * 100;
    if (!(amountPaise > 0)) throw new HttpError(500, 'internal_error');
    const id = crypto.randomUUID();
    // The receipt is our payment's id: the gateway's dashboard and our table can be matched.
    const { orderId } = await gateway.createOrder(amountPaise, id, { plan: String(plan), payment: id });
    await deps.store.saveOrder({ id, userId: user.id, plan: plan as PlanId, amountPaise, orderId });
    return json({ orderId, amountPaise, currency: 'INR', keyId: gateway.keyId, email: user.email });
  }

  async function confirm(gateway: Gateway, userId: string, body: Record<string, unknown>): Promise<Response> {
    const { orderId, paymentId, signature } = body;
    if (!isId(orderId, 'order') || !isId(paymentId, 'pay') || typeof signature !== 'string' || signature.length > 128) throw new HttpError(400, 'bad_request');
    if ((await deps.store.orderOwner(orderId)) !== userId) throw new HttpError(404, 'not_found');
    if (!(await gateway.checkoutSignatureOk(orderId, paymentId, signature))) throw new HttpError(400, 'bad_signature');
    let payment = await gateway.fetchPayment(paymentId);
    if (payment.orderId !== orderId) throw new HttpError(400, 'bad_signature');
    // Accounts set to capture by hand: captured here, so the money is taken only once Pro is given.
    if (payment.status === 'authorized') payment = await gateway.capture(paymentId, payment.amountPaise);
    if (payment.status !== 'captured') throw new HttpError(402, 'not_paid');
    const proUntil = await deps.store.recordPayment(orderId, paymentId, payment.amountPaise);
    if (!proUntil) throw new HttpError(400, 'bad_amount');
    return json({ pro: true, proUntil });
  }

  async function webhook(req: Request, entry: Record<string, string | number | boolean | null>): Promise<Response> {
    if (!deps.gateway) throw new HttpError(503, 'payments_off');
    const signature = req.headers.get('x-razorpay-signature') ?? '';
    const raw = await readText(req);
    if (!signature || !(await deps.gateway.webhookSignatureOk(raw, signature))) throw new HttpError(401, 'bad_signature');
    let event: { event?: unknown; payload?: Record<string, { entity?: Record<string, unknown> }> };
    try {
      event = JSON.parse(raw);
    } catch {
      throw new HttpError(400, 'bad_request');
    }
    entry.event = String(event.event);
    const payment = event.payload?.payment?.entity;
    const refund = event.payload?.refund?.entity;
    if ((event.event === 'payment.captured' || event.event === 'order.paid') && payment && payment.status === 'captured') {
      const granted = await deps.store.recordPayment(String(payment.order_id), String(payment.id), Number(payment.amount));
      entry.granted = granted !== null;
    } else if (event.event === 'refund.processed' && refund) {
      await deps.store.recordRefund(String(refund.payment_id), Number(refund.amount));
    }
    // Every signed event is answered 200, handled or not, so the gateway doesn't send it again.
    return json({ ok: true });
  }
}

async function readText(req: Request): Promise<string> {
  if (Number(req.headers.get('content-length') ?? '0') > MAX_WEBHOOK_BYTES) throw new HttpError(413, 'payload_too_large');
  const text = await req.text();
  if (text.length > MAX_WEBHOOK_BYTES) throw new HttpError(413, 'payload_too_large');
  return text;
}
