// Permanently deletes the caller's account and all their data (required by
// the App Store and Google Play). Every user table cascades from auth.users.
// POST { confirm: "DELETE" }
import { createClient } from 'npm:@supabase/supabase-js@2';
import { errorResponse, json, preflight, requireUser } from '../_shared/http.ts';

const admin = createClient(Deno.env.get('SUPABASE_URL')!, Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!, {
  auth: { persistSession: false },
});

Deno.serve(async (req) => {
  try {
    const pre = preflight(req);
    if (pre) return pre;
    if (req.method !== 'POST') return json({ error: 'method_not_allowed' }, 405);
    const user = await requireUser(req, admin);
    const body = await req.json().catch(() => ({}));
    if (body?.confirm !== 'DELETE') return json({ error: 'confirmation_required' }, 400);

    const { error } = await admin.auth.admin.deleteUser(user.id);
    if (error) throw error;
    return json({ deleted: true });
  } catch (err) {
    return errorResponse(err);
  }
});
