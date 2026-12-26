// Pro passes bought on the website. Logic lives in handler.ts (tested with fakes); this file wires in
// the database and the gateways whose secrets are set: Cashfree (CASHFREE_*, the default) and
// Razorpay (RAZORPAY_*, a backup). PAYMENTS_GATEWAY=razorpay sends new orders to Razorpay.
import { adminClient } from '../_shared/admin.ts';
import { requireFreshUser } from '../_shared/http.ts';
import { cashfreeFromEnv } from './cashfree.ts';
import type { Gateway, GatewayName } from './gateway.ts';
import { createHandler } from './handler.ts';
import { razorpayFromEnv } from './razorpay.ts';
import { supabaseStore } from './supabase-store.ts';

const admin = adminClient();
const env = (name: string) => Deno.env.get(name);

const gateways: Partial<Record<GatewayName, Gateway>> = {};
const cashfree = cashfreeFromEnv(env);
const razorpay = razorpayFromEnv(env);
if (cashfree) gateways.cashfree = cashfree;
if (razorpay) gateways.razorpay = razorpay;

Deno.serve(
  createHandler({
    authenticate: async (req) => {
      const user = await requireFreshUser(req, admin);
      return { id: user.id, email: user.email ?? null };
    },
    store: supabaseStore(admin),
    gateways,
    active: env('PAYMENTS_GATEWAY') === 'razorpay' ? 'razorpay' : 'cashfree',
  }),
);
