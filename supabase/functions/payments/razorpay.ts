// Razorpay, kept as a ready backup gateway (PAYMENTS_GATEWAY=razorpay): its REST API (orders,
// payments) and its signatures. Docs: razorpay.com/docs/api/orders, /payments, /webhooks.
import { HttpError } from '../_shared/http.ts';
import type { Gateway, Paid, WebhookEvent } from './gateway.ts';
import { gatewayCall, hmac, timingSafeEqual } from './gateway.ts';

const API = 'https://api.razorpay.com/v1';

type Env = (name: string) => string | undefined;
const isId = (v: unknown, prefix: string): v is string => typeof v === 'string' && v.length <= 64 && new RegExp(`^${prefix}_[A-Za-z0-9]+$`).test(v);

/** The gateway from the RAZORPAY_* secrets, or null while they aren't all set. */
export function razorpayFromEnv(env: Env, fetcher: typeof fetch = fetch): Gateway | null {
  const keyId = env('RAZORPAY_KEY_ID') ?? '';
  const keySecret = env('RAZORPAY_KEY_SECRET') ?? '';
  const webhookSecret = env('RAZORPAY_WEBHOOK_SECRET') ?? '';
  if (!/^rzp_(test|live)_/.test(keyId) || !keySecret || webhookSecret.length < 16) return null;
  const headers = { Authorization: `Basic ${btoa(`${keyId}:${keySecret}`)}` };
  const errorCode = (d: Record<string, unknown>) => (d.error as { code?: unknown } | undefined)?.code;
  const call = async (method: 'GET' | 'POST', path: string, body?: unknown) =>
    (await gatewayCall(fetcher, 'razorpay', `${API}${path}`, { method, headers, body }, errorCode)) as Record<string, unknown>;

  return {
    name: 'razorpay',

    async createOrder(o) {
      const order = await call('POST', '/orders', { amount: o.amountPaise, currency: 'INR', receipt: o.id, notes: { plan: o.plan, payment: o.id } });
      const orderId = String(order.id);
      return { orderId, checkout: { keyId, phone: o.phone } };
    },

    async paidPayment(orderId, proof): Promise<Paid | null> {
      const { paymentId, signature } = proof;
      if (!isId(paymentId, 'pay') || typeof signature !== 'string' || signature.length > 128) throw new HttpError(400, 'bad_request');
      // razorpay_signature: HMAC-SHA256 of "order_id|payment_id" with the key secret.
      if (!timingSafeEqual(await hmac(keySecret, `${orderId}|${paymentId}`, 'hex'), signature)) throw new HttpError(400, 'bad_signature');
      let payment = await call('GET', `/payments/${encodeURIComponent(paymentId)}`);
      if (String(payment.order_id) !== orderId) throw new HttpError(400, 'bad_signature');
      // Accounts set to capture by hand: captured here, so the money is taken only once Pro is given.
      if (payment.status === 'authorized') payment = await call('POST', `/payments/${encodeURIComponent(paymentId)}/capture`, { amount: payment.amount, currency: 'INR' });
      if (payment.status !== 'captured') return null;
      return { paymentId, amountPaise: Number(payment.amount) };
    },

    ownsWebhook: (h) => h.has('x-razorpay-signature'),

    async readWebhook(h, raw): Promise<WebhookEvent | null> {
      // X-Razorpay-Signature: HMAC-SHA256 of the raw body with the webhook secret.
      const signature = h.get('x-razorpay-signature') ?? '';
      if (!signature || !timingSafeEqual(await hmac(webhookSecret, raw, 'hex'), signature)) return null;
      let event: { event?: unknown; payload?: Record<string, { entity?: Record<string, unknown> }> };
      try {
        event = JSON.parse(raw);
      } catch {
        return { kind: 'ignored', type: 'unreadable' };
      }
      const type = String(event.event);
      const payment = event.payload?.payment?.entity;
      const refund = event.payload?.refund?.entity;
      if ((type === 'payment.captured' || type === 'order.paid') && payment?.status === 'captured') {
        return { kind: 'paid', orderId: String(payment.order_id), paid: { paymentId: String(payment.id), amountPaise: Number(payment.amount) } };
      }
      if (type === 'refund.processed' && refund) return { kind: 'refunded', paymentId: String(refund.payment_id), amountPaise: Number(refund.amount) };
      return { kind: 'ignored', type };
    },
  };
}
