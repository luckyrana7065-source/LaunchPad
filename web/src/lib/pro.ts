'use client';
// Buying Pro on the website: the payments Edge Function makes the order and turns Pro on once the
// gateway's checkout returns (docs/payments.md). The site holds no gateway secret.
import { supabase } from './supabase';

export type ProPlan = 'pro_monthly' | 'pro_6_months';
export type MyPlan = { pro: boolean; proUntil: string | null };
export type Order = { orderId: string; amountPaise: number; currency: string; keyId: string; email: string | null };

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

export async function startOrder(plan: ProPlan): Promise<Order> {
  const { data, error } = await supabase().functions.invoke('payments', { body: { action: 'order', plan } });
  if (error) throw error;
  return data as Order;
}

export async function confirmPayment(p: { orderId: string; paymentId: string; signature: string }): Promise<{ proUntil: string }> {
  const { data, error } = await supabase().functions.invoke('payments', { body: { action: 'confirm', ...p } });
  if (error) throw error;
  return data as { proUntil: string };
}

type CheckoutResult = { razorpay_payment_id: string; razorpay_order_id: string; razorpay_signature: string };
type RazorpayCtor = new (options: Record<string, unknown>) => { open(): void; on(event: string, cb: (r: unknown) => void): void };

const CHECKOUT_JS = 'https://checkout.razorpay.com/v1/checkout.js';

function loadCheckout(): Promise<RazorpayCtor> {
  const w = window as unknown as { Razorpay?: RazorpayCtor };
  if (w.Razorpay) return Promise.resolve(w.Razorpay);
  return new Promise((resolve, reject) => {
    const script = document.createElement('script');
    script.src = CHECKOUT_JS;
    script.async = true;
    script.onload = () => (w.Razorpay ? resolve(w.Razorpay) : reject(new Error('network')));
    script.onerror = () => reject(new Error('network'));
    document.head.appendChild(script);
  });
}

/**
 * Opens the gateway's checkout for an order. Resolves with what to confirm, or null when the person
 * closed it without paying.
 */
export async function payOrder(order: Order, description: string): Promise<{ orderId: string; paymentId: string; signature: string } | null> {
  const Razorpay = await loadCheckout();
  return new Promise((resolve) => {
    const checkout = new Razorpay({
      key: order.keyId,
      amount: order.amountPaise,
      currency: order.currency,
      order_id: order.orderId,
      name: 'NaukriSwitch',
      description,
      prefill: order.email ? { email: order.email } : {},
      theme: { color: '#4F46E5' },
      modal: { ondismiss: () => resolve(null) },
      handler: (r: CheckoutResult) => resolve({ orderId: r.razorpay_order_id, paymentId: r.razorpay_payment_id, signature: r.razorpay_signature }),
    });
    checkout.open();
  });
}
