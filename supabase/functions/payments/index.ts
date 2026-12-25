// Pro passes bought on the website. Logic lives in handler.ts (tested with fakes); this file wires in
// the database and the gateway (Razorpay, from the RAZORPAY_* secrets).
import { adminClient } from '../_shared/admin.ts';
import { requireFreshUser } from '../_shared/http.ts';
import { createHandler } from './handler.ts';
import { razorpayFromEnv } from './razorpay.ts';
import { supabaseStore } from './supabase-store.ts';

const admin = adminClient();

Deno.serve(
  createHandler({
    authenticate: async (req) => {
      const user = await requireFreshUser(req, admin);
      return { id: user.id, email: user.email ?? null };
    },
    store: supabaseStore(admin),
    gateway: razorpayFromEnv((name) => Deno.env.get(name)),
  }),
);
