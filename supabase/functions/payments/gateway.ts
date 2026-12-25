// What every payment gateway gives the payments function: making an order, telling whether it was
// paid, and reading its signed webhooks. Cashfree is the default (cashfree.ts); Razorpay is kept as a
// ready backup (razorpay.ts). The PAYMENTS_GATEWAY secret picks the one new orders use.
import { HttpError } from '../_shared/http.ts';

export const GATEWAYS = ['cashfree', 'razorpay'] as const;
export type GatewayName = (typeof GATEWAYS)[number];

/** A payment the gateway says went through: its id, and the amount actually paid. */
export type Paid = { paymentId: string; amountPaise: number };

export type NewOrder = {
  /** Our payments.id (a uuid): the gateway's dashboard and our table can be matched. */
  id: string;
  amountPaise: number;
  plan: string;
  userId: string;
  email: string | null;
  /** 10 digits; passed to the gateway for this payment only, never stored or logged. */
  phone: string;
};

/** What the browser needs to open the checkout. Never a secret. */
export type Checkout = Record<string, string | number | null>;

export type WebhookEvent =
  | { kind: 'paid'; orderId: string; paid: Paid }
  | { kind: 'refunded'; paymentId: string; amountPaise: number }
  | { kind: 'ignored'; type: string };

export interface Gateway {
  name: GatewayName;
  createOrder(order: NewOrder): Promise<{ orderId: string; checkout: Checkout }>;
  /**
   * The order's successful payment, or null while it isn't paid. `proof` is what the browser's
   * checkout returned: Razorpay signs it; Cashfree needs none (its order is read from its server).
   */
  paidPayment(orderId: string, proof: Record<string, unknown>): Promise<Paid | null>;
  /** Whether a webhook request carries this gateway's signature header. */
  ownsWebhook(headers: Headers): boolean;
  /** The webhook's event, or null when its signature doesn't check out. */
  readWebhook(headers: Headers, rawBody: string): Promise<WebhookEvent | null>;
}

const TIMEOUT_MS = 15_000;

export async function hmac(secret: string, message: string, encoding: 'hex' | 'base64'): Promise<string> {
  const enc = new TextEncoder();
  const key = await crypto.subtle.importKey('raw', enc.encode(secret), { name: 'HMAC', hash: 'SHA-256' }, false, ['sign']);
  const mac = new Uint8Array(await crypto.subtle.sign('HMAC', key, enc.encode(message)));
  return encoding === 'hex' ? Array.from(mac, (b) => b.toString(16).padStart(2, '0')).join('') : btoa(String.fromCharCode(...mac));
}

export function timingSafeEqual(a: string, b: string): boolean {
  const [x, y] = [new TextEncoder().encode(a), new TextEncoder().encode(b)];
  let diff = x.length ^ y.length;
  for (let i = 0; i < Math.max(x.length, y.length); i++) diff |= (x[i] ?? 0) ^ (y[i] ?? 0);
  return diff === 0;
}

/** Rupees as the gateway writes them (499 or 499.00) to paise, without float drift. */
export const rupeesToPaise = (v: unknown): number => Math.round(Number(v) * 100);

/**
 * One call to a gateway's REST API. Failures become payments_unavailable: only the gateway's own
 * error code is logged, because its message can quote what was sent.
 */
export async function gatewayCall(
  fetcher: typeof fetch,
  gateway: GatewayName,
  url: string,
  init: { method: 'GET' | 'POST'; headers: Record<string, string>; body?: unknown },
  errorCode: (data: Record<string, unknown>) => unknown,
): Promise<Record<string, unknown> | Record<string, unknown>[]> {
  let res: Response;
  try {
    res = await fetcher(url, {
      method: init.method,
      headers: { ...init.headers, ...(init.body ? { 'Content-Type': 'application/json' } : {}) },
      body: init.body ? JSON.stringify(init.body) : undefined,
      signal: AbortSignal.timeout(TIMEOUT_MS),
    });
  } catch {
    throw new HttpError(503, 'payments_unavailable', 10);
  }
  const data = (await res.json().catch(() => ({}))) as Record<string, unknown> | Record<string, unknown>[];
  if (!res.ok) {
    const code = Array.isArray(data) ? null : errorCode(data);
    console.error(JSON.stringify({ fn: 'payments', gateway, gateway_status: res.status, gateway_error: typeof code === 'string' ? code : null }));
    throw new HttpError(res.status >= 500 ? 503 : 502, 'payments_unavailable', res.status >= 500 ? 10 : undefined);
  }
  return data;
}
