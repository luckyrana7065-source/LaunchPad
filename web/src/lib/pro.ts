'use client';
// Buying Pro on the website: the payments Edge Function makes the order and turns Pro on once the
// gateway's checkout returns (docs/payments.md). The site holds no gateway secret.
import { supabase } from './supabase';

export type ProPlan = 'pro_monthly' | 'pro_6_months';
export type MyPlan = { pro: boolean; proUntil: string | null };
/** What the payments function returns for a new order: the gateway's public checkout details only. */
export type Order = {
  gateway: 'cashfree' | 'razorpay';
  orderId: string;
  amountPaise: number;
  currency: string;
  email: string | null;
  /** Cashfree */
  paymentSessionId?: string;
  mode?: 'sandbox' | 'production';
  /** Razorpay */
  keyId?: string;
  phone?: string;
};
/** What the payments function needs to check an order (Razorpay adds its signature). */
export type Proof = { orderId: string; paymentId?: string; signature?: string };

/** The web_payments switch (feature_flags is readable by anyone): false shows "opens soon". */
export async function paymentsOpen(): Promise<boolean> {
  const { data, error } = await supabase().from('feature_flags').select('enabled').eq('key', 'web_payments').abortSignal(AbortSignal.timeout(8000)).maybeSingle();
  if (error) throw error;
  return data?.enabled === true;
}

export async function myPlan(): Promise<MyPlan> {
  const { data, error } = await supabase().rpc('my_plan');
  if (error) throw error;
  const row = (Array.isArray(data) ? data[0] : data) as { pro?: boolean; pro_until?: string | null } | undefined;
  return { pro: row?.pro === true, proUntil: row?.pro_until ?? null };
}

export async function startOrder(plan: ProPlan, phone: string): Promise<Order> {
  const { data, error } = await supabase().functions.invoke('payments', { body: { action: 'order', plan, phone } });
  if (error) throw error;
  return data as Order;
}

export async function confirmPayment(p: Proof): Promise<{ proUntil: string }> {
  const { data, error } = await supabase().functions.invoke('payments', { body: { action: 'confirm', ...p } });
  if (error) throw error;
  return data as { proUntil: string };
}

function loadScript<T>(src: string, ready: () => T | undefined): Promise<T> {
  const now = ready();
  if (now) return Promise.resolve(now);
  return new Promise((resolve, reject) => {
    const script = document.createElement('script');
    script.src = src;
    script.async = true;
    script.onload = () => {
      const loaded = ready();
      if (loaded) resolve(loaded);
      else reject(new Error('network'));
    };
    script.onerror = () => reject(new Error('network'));
    document.head.appendChild(script);
  });
}

// Cashfree's checkout (cashfree.js v3, the URL its npm loader @cashfreepayments/cashfree-js uses).
type CashfreeCheckout = { checkout(o: { paymentSessionId: string; redirectTarget: '_modal' }): Promise<{ error?: unknown } | undefined> };
type CashfreeFactory = (o: { mode: 'sandbox' | 'production' }) => CashfreeCheckout;
const CASHFREE_JS = 'https://sdk.cashfree.com/js/v3/cashfree.js';

// Razorpay's checkout, kept for the backup gateway.
type RazorpayResult = { razorpay_payment_id: string; razorpay_order_id: string; razorpay_signature: string };
type RazorpayCtor = new (options: Record<string, unknown>) => { open(): void };
const RAZORPAY_JS = 'https://checkout.razorpay.com/v1/checkout.js';

/**
 * Opens the gateway's checkout for an order. Resolves with what to confirm, and whether the person
 * closed it. The server always asks the gateway itself whether the order was paid (Cashfree's own
 * advice), so nothing the browser says turns Pro on.
 */
export async function payOrder(order: Order, description: string): Promise<{ proof: Proof; closed: boolean } | null> {
  if (order.gateway === 'cashfree') {
    const factory = await loadScript(CASHFREE_JS, () => (window as unknown as { Cashfree?: CashfreeFactory }).Cashfree);
    const result = await factory({ mode: order.mode ?? 'production' }).checkout({ paymentSessionId: order.paymentSessionId ?? '', redirectTarget: '_modal' });
    return { proof: { orderId: order.orderId }, closed: Boolean(result?.error) };
  }
  const Razorpay = await loadScript(RAZORPAY_JS, () => (window as unknown as { Razorpay?: RazorpayCtor }).Razorpay);
  return new Promise((resolve) => {
    new Razorpay({
      key: order.keyId,
      amount: order.amountPaise,
      currency: order.currency,
      order_id: order.orderId,
      name: 'NaukriSwitch',
      description,
      prefill: { ...(order.email ? { email: order.email } : {}), ...(order.phone ? { contact: order.phone } : {}) },
      theme: { color: '#4F46E5' },
      modal: { ondismiss: () => resolve(null) },
      handler: (r: RazorpayResult) => resolve({ proof: { orderId: r.razorpay_order_id, paymentId: r.razorpay_payment_id, signature: r.razorpay_signature }, closed: false }),
    }).open();
  });
}
