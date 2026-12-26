// The payments tables, through the service role. Pro is turned on only by public.record_payment.
import type { SupabaseClient } from 'npm:@supabase/supabase-js@2';
import type { GatewayName } from './gateway.ts';
import type { PaymentsStore } from './handler.ts';

export function supabaseStore(admin: SupabaseClient): PaymentsStore {
  return {
    async paymentsOn() {
      const { data, error } = await admin.from('feature_flags').select('enabled').eq('key', 'web_payments').maybeSingle();
      if (error) throw error;
      return data?.enabled === true;
    },
    async priceInr(plan) {
      const { data, error } = await admin.from('plans').select('price_inr').eq('id', plan).single();
      if (error) throw error;
      return Number(data.price_inr);
    },
    async ordersInLastHour(userId) {
      const since = new Date(Date.now() - 3600_000).toISOString();
      const { count, error } = await admin.from('payments').select('id', { count: 'exact', head: true }).eq('user_id', userId).gte('created_at', since);
      if (error) throw error;
      return count ?? 0;
    },
    async saveOrder(row) {
      const { error } = await admin
        .from('payments')
        .insert({ id: row.id, user_id: row.userId, plan_id: row.plan, amount_paise: row.amountPaise, gateway: row.gateway, gateway_order_id: row.orderId });
      if (error) throw error;
    },
    async recordPayment(orderId, paymentId, amountPaise) {
      const { data, error } = await admin.rpc('record_payment', { order_id: orderId, payment_id: paymentId, paid_paise: amountPaise });
      if (error) throw error;
      return typeof data === 'string' ? data : null;
    },
    async recordRefund(paymentId, amountPaise) {
      const { error } = await admin.rpc('record_refund', { payment_id: paymentId, refunded_paise: amountPaise });
      if (error) throw error;
    },
    async orderInfo(orderId) {
      const { data, error } = await admin.from('payments').select('user_id, gateway').eq('gateway_order_id', orderId).maybeSingle();
      if (error) throw error;
      return data ? { userId: (data.user_id as string | null) ?? null, gateway: data.gateway as GatewayName } : null;
    },
  };
}
