// Pro passes bought on naukriswitch.com/pro. docs/payments.md has the setup and the flow:
//   1. { action: 'order', plan, phone }  signed in: makes a gateway order at the plan's price.
//   2. the gateway's checkout runs in the browser.
//   3. { action: 'confirm', orderId, … }  signed in: asks the gateway whether the order was paid
//                                          (Razorpay: checks its signature too) and turns Pro on.
//   4. POST …/payments/webhook            the gateway, signed: the same for a person who closed the
//                                          page, and full refunds (Pro given by that payment ends).
// Pro is only ever turned on by record_payment, after the gateway itself says the order was paid.
import { errorResponse, HttpError, json, preflight, readJsonBody } from '../_shared/http.ts';
import type { Gateway, GatewayName } from './gateway.ts';

export const PLANS = ['pro_monthly', 'pro_6_months'] as const;
export type PlanId = (typeof PLANS)[number];

/** A person can start this many checkouts an hour (each makes a gateway order). */
export const ORDERS_PER_HOUR = 10;
const MAX_WEBHOOK_BYTES = 64 * 1024;

/** An Indian mobile number, 10 digits (a +91 or 0 in front is dropped). */
export function normalizePhone(v: unknown): string | null {
  if (typeof v !== 'string' || v.length > 20) return null;
  const digits = v.replace(/[\s-]/g, '').replace(/^(\+91|0091|91(?=\d{10}$)|0)/, '');
  return /^[6-9]\d{9}$/.test(digits) ? digits : null;
}

export interface PaymentsStore {
  /** The web_payments flag. */
  paymentsOn(): Promise<boolean>;
  /** The plan's price in rupees, from public.plans. */
  priceInr(plan: PlanId): Promise<number>;
  ordersInLastHour(userId: string): Promise<number>;
  /** A checkout: a payments row in 'created'. */
  saveOrder(row: { id: string; userId: string; plan: PlanId; amountPaise: number; gateway: GatewayName; orderId: string }): Promise<void>;
  /** public.record_payment: the Pro end date, or null when the order or amount isn't ours. */
  recordPayment(orderId: string, paymentId: string, amountPaise: number): Promise<string | null>;
  recordRefund(paymentId: string, amountPaise: number): Promise<void>;
  /** Whose order this is and which gateway made it (null when unknown). */
  orderInfo(orderId: string): Promise<{ userId: string | null; gateway: GatewayName } | null>;
}

export type Deps = {
  authenticate: (req: Request) => Promise<{ id: string; email: string | null }>;
  store: PaymentsStore;
  /** The gateways whose secrets are set. */
  gateways: Partial<Record<GatewayName, Gateway>>;
  /** The one new orders go to (PAYMENTS_GATEWAY; Cashfree by default). */
  active: GatewayName;
  log?: (entry: Record<string, string | number | boolean | null>) => void;
};

const isOrderId = (v: unknown): v is string => typeof v === 'string' && /^[A-Za-z0-9_-]{3,64}$/.test(v);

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
        const user = await deps.authenticate(req);
        const body = (await readJsonBody(req, 2048)) as Record<string, unknown> | null;
        entry.action = String(body?.action);
        if (body?.action === 'order') response = await order(user, body);
        else if (body?.action === 'confirm') response = await confirm(user.id, body, entry);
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

  async function order(user: { id: string; email: string | null }, body: Record<string, unknown>): Promise<Response> {
    const gateway = deps.gateways[deps.active];
    if (!gateway || !(await deps.store.paymentsOn())) throw new HttpError(503, 'payments_off');
    const plan = body.plan as PlanId;
    if (!PLANS.includes(plan)) throw new HttpError(400, 'bad_request');
    const phone = normalizePhone(body.phone);
    if (!phone) throw new HttpError(400, 'bad_phone');
    if ((await deps.store.ordersInLastHour(user.id)) >= ORDERS_PER_HOUR) throw new HttpError(429, 'too_many_orders', 600);
    const amountPaise = (await deps.store.priceInr(plan)) * 100;
    if (!(amountPaise > 0)) throw new HttpError(500, 'internal_error');
    const id = crypto.randomUUID();
    const { orderId, checkout } = await gateway.createOrder({ id, amountPaise, plan, userId: user.id, email: user.email, phone });
    await deps.store.saveOrder({ id, userId: user.id, plan, amountPaise, gateway: gateway.name, orderId });
    return json({ ...checkout, gateway: gateway.name, orderId, amountPaise, currency: 'INR', email: user.email });
  }

  // Works for an order made before a switch of gateway, and while new orders are switched off:
  // someone who has paid always gets their Pro.
  async function confirm(userId: string, body: Record<string, unknown>, entry: Record<string, string | number | boolean | null>): Promise<Response> {
    const { orderId } = body;
    if (!isOrderId(orderId)) throw new HttpError(400, 'bad_request');
    const info = await deps.store.orderInfo(orderId);
    if (!info || info.userId !== userId) throw new HttpError(404, 'not_found');
    entry.gateway = info.gateway;
    const gateway = deps.gateways[info.gateway];
    if (!gateway) throw new HttpError(503, 'payments_off');
    const paid = await gateway.paidPayment(orderId, body);
    if (!paid) throw new HttpError(402, 'not_paid');
    const proUntil = await deps.store.recordPayment(orderId, paid.paymentId, paid.amountPaise);
    if (!proUntil) throw new HttpError(400, 'bad_amount');
    return json({ pro: true, proUntil });
  }

  async function webhook(req: Request, entry: Record<string, string | number | boolean | null>): Promise<Response> {
    const gateway = Object.values(deps.gateways).find((g) => g?.ownsWebhook(req.headers));
    if (!gateway) throw new HttpError(Object.keys(deps.gateways).length ? 401 : 503, Object.keys(deps.gateways).length ? 'bad_signature' : 'payments_off');
    entry.gateway = gateway.name;
    const event = await gateway.readWebhook(req.headers, await readText(req));
    if (!event) throw new HttpError(401, 'bad_signature');
    entry.event = event.kind === 'ignored' ? event.type : event.kind;
    if (event.kind === 'paid') {
      const granted = await deps.store.recordPayment(event.orderId, event.paid.paymentId, event.paid.amountPaise);
      entry.granted = granted !== null;
    } else if (event.kind === 'refunded') {
      await deps.store.recordRefund(event.paymentId, event.amountPaise);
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
