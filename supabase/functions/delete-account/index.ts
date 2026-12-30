// Permanently deletes the caller's account and all their data (required by
// the App Store and Google Play). Every user table cascades from auth.users.
// Before it goes, the database keeps how many free uses it had this month, for
// 30 days, under a key made from its email (20270116000001_free_use_after_delete.sql).
// POST { confirm: "DELETE" }
import { adminClient } from '../_shared/admin.ts';
import { errorResponse, json, preflight, requireFreshUser } from '../_shared/http.ts';

const admin = adminClient();

Deno.serve(async (req) => {
  try {
    const pre = preflight(req);
    if (pre) return pre;
    if (req.method !== 'POST') return json({ error: 'method_not_allowed' }, 405);
    const user = await requireFreshUser(req, admin);
    const body = await req.json().catch(() => ({}));
    if (body?.confirm !== 'DELETE') return json({ error: 'confirmation_required' }, 400);

    const { error } = await admin.auth.admin.deleteUser(user.id);
    if (error) throw error;
    return json({ deleted: true });
  } catch (err) {
    return errorResponse(err);
  }
});
