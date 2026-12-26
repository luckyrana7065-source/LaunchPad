// Cashfree Payments, the default gateway: its Payment Gateway API (orders, payments) and its webhook
// signature. Formats are from Cashfree's official SDK (npm cashfree-pg 6.x, API version 2026-01-01):
//   POST /orders, GET /orders/{id}, GET /orders/{id}/payments; headers x-client-id, x-client-secret,
//   x-api-version; webhooks signed base64(HMAC-SHA256(x-webhook-timestamp + raw body, secret key)).
import type { Gateway, Paid, WebhookEvent } from './gateway.ts';
import { gatewayCall, hmac, rupeesToPaise, timingSafeEqual } from './gateway.ts';

export const CASHFREE_API_VERSION = '2026-01-01';
const BASE = { production: 'https://api.cashfree.com/pg', sandbox: 'https://sandbox.cashfree.com/pg' } as const;

type Env = (name: string) => string | undefined;

/** Our order id for a payments row: "ns_" + the uuid's 32 hex digits (Cashfree allows 3–50 of [A-Za-z0-9_-]). */
export const cashfreeOrderId = (paymentId: string) => `ns_${paymentId.replaceAll('-', '')}`;

/**
 * The gateway from the CASHFREE_* secrets, or null while they aren't all set:
 *   CASHFREE_APP_ID, CASHFREE_SECRET_KEY, CASHFREE_ENV ("sandbox" for test keys, "production").
 */
export function cashfreeFromEnv(env: Env, fetcher: typeof fetch = fetch): Gateway | null {
  const appId = env('CASHFREE_APP_ID') ?? '';
  const secret = env('CASHFREE_SECRET_KEY') ?? '';
  const mode = env('CASHFREE_ENV') ?? '';
  if (!appId || secret.length < 16 || (mode !== 'sandbox' && mode !== 'production')) return null;
  const base = BASE[mode];
  const site = (env('PUBLIC_SITE_URL') ?? 'https://naukriswitch.com').replace(/\/+$/, '');
  const supabaseUrl = (env('SUPABASE_URL') ?? '').replace(/\/+$/, '');
  const headers = { 'x-client-id': appId, 'x-client-secret': secret, 'x-api-version': CASHFREE_API_VERSION };
  const errorCode = (d: Record<string, unknown>) => d.code;

  const call = (method: 'GET' | 'POST', path: string, body?: unknown, extra: Record<string, string> = {}) =>
    gatewayCall(fetcher, 'cashfree', `${base}${path}`, { method, headers: { ...headers, ...extra }, body }, errorCode);

  return {
    name: 'cashfree',

    async createOrder(o) {
      const orderId = cashfreeOrderId(o.id);
      const order = (await call(
        'POST',
        '/orders',
        {
          order_id: orderId,
          order_amount: o.amountPaise / 100,
          order_currency: 'INR',
          customer_details: { customer_id: o.userId, customer_phone: o.phone, ...(o.email ? { customer_email: o.email } : {}) },
          order_meta: {
            // If the bank's page takes the whole tab, the person comes back here and Pro is confirmed.
            return_url: `${site}/pro/?order=${orderId}`,
            ...(supabaseUrl.startsWith('https://') ? { notify_url: `${supabaseUrl}/functions/v1/payments/webhook` } : {}),
          },
          order_note: `NaukriSwitch ${o.plan}`,
          order_tags: { plan: o.plan, payment: o.id },
        },
        // A retry of the same order never makes a second one.
        { 'x-idempotency-key': o.id },
      )) as Record<string, unknown>;
      const session = order.payment_session_id;
      if (typeof session !== 'string' || !session) throw new Error('cashfree: no payment_session_id');
      return { orderId, checkout: { paymentSessionId: session, mode } };
    },

    async paidPayment(orderId): Promise<Paid | null> {
      const order = (await call('GET', `/orders/${encodeURIComponent(orderId)}`)) as Record<string, unknown>;
      if (order.order_status !== 'PAID') return null;
      const payments = await call('GET', `/orders/${encodeURIComponent(orderId)}/payments`);
      const ok = (Array.isArray(payments) ? payments : []).find((p) => p.payment_status === 'SUCCESS');
      if (!ok || ok.cf_payment_id == null) return null;
      return { paymentId: String(ok.cf_payment_id), amountPaise: rupeesToPaise(ok.payment_amount) };
    },

    ownsWebhook: (h) => h.has('x-webhook-signature') && h.has('x-webhook-timestamp'),

    async readWebhook(h, raw): Promise<WebhookEvent | null> {
      const signature = h.get('x-webhook-signature') ?? '';
      const timestamp = h.get('x-webhook-timestamp') ?? '';
      if (!signature || !timestamp || !timingSafeEqual(await hmac(secret, timestamp + raw, 'base64'), signature)) return null;
      let event: { type?: unknown; data?: Record<string, Record<string, unknown> | undefined> };
      try {
        event = JSON.parse(raw);
      } catch {
        return { kind: 'ignored', type: 'unreadable' };
      }
      const type = String(event.type);
      const payment = event.data?.payment;
      const order = event.data?.order;
      const refund = event.data?.refund;
      if (type === 'PAYMENT_SUCCESS_WEBHOOK' && payment?.payment_status === 'SUCCESS' && order?.order_id && payment.cf_payment_id != null) {
        return { kind: 'paid', orderId: String(order.order_id), paid: { paymentId: String(payment.cf_payment_id), amountPaise: rupeesToPaise(payment.payment_amount) } };
      }
      if (type === 'REFUND_STATUS_WEBHOOK' && refund?.refund_status === 'SUCCESS' && refund.cf_payment_id != null) {
        return { kind: 'refunded', paymentId: String(refund.cf_payment_id), amountPaise: rupeesToPaise(refund.refund_amount) };
      }
      return { kind: 'ignored', type };
    },
  };
}
