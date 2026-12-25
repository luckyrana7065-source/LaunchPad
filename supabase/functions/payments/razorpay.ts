// Razorpay, the payment gateway: its REST API (orders, payments) and its signatures.
// Docs: razorpay.com/docs/api/orders, /payments, /webhooks.
import { HttpError } from '../_shared/http.ts';

export type GatewayPayment = { id: string; orderId: string; amountPaise: number; status: string };

export interface Gateway {
  /** The public key the checkout opens with (rzp_test_… or rzp_live_…). */
  keyId: string;
  createOrder(amountPaise: number, receipt: string, notes: Record<string, string>): Promise<{ orderId: string }>;
  fetchPayment(paymentId: string): Promise<GatewayPayment>;
  capture(paymentId: string, amountPaise: number): Promise<GatewayPayment>;
  /** razorpay_signature from the checkout: HMAC-SHA256 of "order_id|payment_id" with the key secret. */
  checkoutSignatureOk(orderId: string, paymentId: string, signature: string): Promise<boolean>;
  /** X-Razorpay-Signature on a webhook: HMAC-SHA256 of the raw body with the webhook secret. */
  webhookSignatureOk(rawBody: string, signature: string): Promise<boolean>;
}

const API = 'https://api.razorpay.com/v1';
const TIMEOUT_MS = 15_000;

export async function hmacHex(secret: string, message: string): Promise<string> {
  const enc = new TextEncoder();
  const key = await crypto.subtle.importKey('raw', enc.encode(secret), { name: 'HMAC', hash: 'SHA-256' }, false, ['sign']);
  const mac = new Uint8Array(await crypto.subtle.sign('HMAC', key, enc.encode(message)));
  return Array.from(mac, (b) => b.toString(16).padStart(2, '0')).join('');
}

export function timingSafeEqual(a: string, b: string): boolean {
  const [x, y] = [new TextEncoder().encode(a), new TextEncoder().encode(b)];
  let diff = x.length ^ y.length;
  for (let i = 0; i < Math.max(x.length, y.length); i++) diff |= (x[i] ?? 0) ^ (y[i] ?? 0);
  return diff === 0;
}

function toPayment(v: Record<string, unknown>): GatewayPayment {
  return { id: String(v.id ?? ''), orderId: String(v.order_id ?? ''), amountPaise: Number(v.amount ?? 0), status: String(v.status ?? '') };
}

/** The gateway from the RAZORPAY_* secrets, or null while they aren't all set. */
export function razorpayFromEnv(env: (name: string) => string | undefined, fetcher: typeof fetch = fetch): Gateway | null {
  const keyId = env('RAZORPAY_KEY_ID') ?? '';
  const keySecret = env('RAZORPAY_KEY_SECRET') ?? '';
  const webhookSecret = env('RAZORPAY_WEBHOOK_SECRET') ?? '';
  if (!/^rzp_(test|live)_/.test(keyId) || !keySecret || webhookSecret.length < 16) return null;
  const auth = `Basic ${btoa(`${keyId}:${keySecret}`)}`;

  async function call(method: 'GET' | 'POST', path: string, body?: unknown): Promise<Record<string, unknown>> {
    let res: Response;
    try {
      res = await fetcher(`${API}${path}`, {
        method,
        headers: { Authorization: auth, ...(body ? { 'Content-Type': 'application/json' } : {}) },
        body: body ? JSON.stringify(body) : undefined,
        signal: AbortSignal.timeout(TIMEOUT_MS),
      });
    } catch {
      throw new HttpError(503, 'payments_unavailable', 10);
    }
    const data = (await res.json().catch(() => ({}))) as Record<string, unknown>;
    if (!res.ok) {
      // The gateway's own error code only: its description can quote what was sent.
      const code = (data.error as { code?: unknown } | undefined)?.code;
      console.error(JSON.stringify({ fn: 'payments', gateway_status: res.status, gateway_error: typeof code === 'string' ? code : null }));
      throw new HttpError(res.status >= 500 ? 503 : 502, 'payments_unavailable', res.status >= 500 ? 10 : undefined);
    }
    return data;
  }

  return {
    keyId,
    async createOrder(amountPaise, receipt, notes) {
      const order = await call('POST', '/orders', { amount: amountPaise, currency: 'INR', receipt, notes });
      return { orderId: String(order.id) };
    },
    fetchPayment: async (paymentId) => toPayment(await call('GET', `/payments/${encodeURIComponent(paymentId)}`)),
    capture: async (paymentId, amountPaise) => toPayment(await call('POST', `/payments/${encodeURIComponent(paymentId)}/capture`, { amount: amountPaise, currency: 'INR' })),
    checkoutSignatureOk: async (orderId, paymentId, signature) => timingSafeEqual(await hmacHex(keySecret, `${orderId}|${paymentId}`), signature),
    webhookSignatureOk: async (rawBody, signature) => timingSafeEqual(await hmacHex(webhookSecret, rawBody), signature),
  };
}
