// Employer company verification by email OTP.
// POST { action: "send", work_email, company_name, website }
// POST { action: "verify", challenge_id, code }
// POST { action: "signed_in_email", company_name, website }: the employer signed in on the website
//   with a code sent to their work email, so that email is already proven; no second code.
// Switched off until the `employer_portal` feature flag is enabled.
import { adminClient } from '../_shared/admin.ts';
import {
  challengeState,
  checkCode,
  checkWorkEmail,
  generateOtp,
  hashOtp,
  MAX_SENDS_PER_HOUR,
  OTP_TTL_MINUTES,
} from '../_shared/employer-otp.ts';
import type { User } from 'npm:@supabase/supabase-js@2';
import { errorResponse, json, preflight, requireFreshUser } from '../_shared/http.ts';
import { DEFAULT_EMAIL_FROM } from '../_shared/site.ts';

const admin = adminClient();
const OTP_SECRET = Deno.env.get('EMPLOYER_OTP_SECRET')!;
const RESEND_API_KEY = Deno.env.get('RESEND_API_KEY')!;
const FROM = Deno.env.get('EMAIL_FROM') ?? DEFAULT_EMAIL_FROM;

Deno.serve(async (req) => {
  try {
    const pre = preflight(req);
    if (pre) return pre;
    if (req.method !== 'POST') return json({ error: 'method_not_allowed' }, 405);
    const user = await requireFreshUser(req, admin);

    const { data: flag } = await admin.rpc('is_feature_enabled', { flag: 'employer_portal' });
    if (!flag) return json({ error: 'feature_disabled' }, 403);

    const body = await req.json().catch(() => null);
    if (!body || typeof body !== 'object') return json({ error: 'invalid_body' }, 400);

    if (body.action === 'send') return await send(user.id, body);
    if (body.action === 'verify') return await verify(user.id, body);
    if (body.action === 'signed_in_email') return await signedInEmail(req, user, body);
    return json({ error: 'unknown_action' }, 400);
  } catch (err) {
    return errorResponse(err);
  }
});

async function send(userId: string, body: Record<string, unknown>) {
  const workEmail = String(body.work_email ?? '').slice(0, 254);
  const companyName = String(body.company_name ?? '').trim().slice(0, 120);
  const website = String(body.website ?? '').slice(0, 200);
  if (companyName.length < 2) return json({ error: 'invalid_company_name' }, 400);

  const { data: blocked } = await admin.from('blocked_email_domains').select('domain');
  const check = checkWorkEmail(workEmail, website, (blocked ?? []).map((r) => r.domain as string));
  if (!check.ok) return json({ error: check.reason }, 400);

  const since = new Date(Date.now() - 60 * 60 * 1000).toISOString();
  const { count } = await admin
    .from('employer_email_verifications')
    .select('id', { count: 'exact', head: true })
    .eq('user_id', userId)
    .gte('created_at', since);
  if ((count ?? 0) >= MAX_SENDS_PER_HOUR) return json({ error: 'rate_limited' }, 429);

  const challengeId = crypto.randomUUID();
  const code = generateOtp();
  const { error } = await admin.from('employer_email_verifications').insert({
    id: challengeId,
    user_id: userId,
    work_email: check.email,
    domain: check.domain,
    org_name: companyName,
    code_hash: await hashOtp(code, challengeId, OTP_SECRET),
    expires_at: new Date(Date.now() + OTP_TTL_MINUTES * 60 * 1000).toISOString(),
  });
  if (error) throw error;

  const res = await fetch('https://api.resend.com/emails', {
    method: 'POST',
    headers: { Authorization: `Bearer ${RESEND_API_KEY}`, 'Content-Type': 'application/json' },
    body: JSON.stringify({
      from: FROM,
      to: check.email,
      subject: `Your Aspirole verification code: ${code}`,
      text: `Your code to verify ${companyName} on Aspirole is ${code}. It expires in ${OTP_TTL_MINUTES} minutes. If you didn't request this, ignore this email.`,
    }),
  });
  if (!res.ok) throw new Error(`email_send_failed_${res.status}`);

  return json({ challenge_id: challengeId, expires_in_minutes: OTP_TTL_MINUTES });
}

async function verify(userId: string, body: Record<string, unknown>) {
  const challengeId = String(body.challenge_id ?? '');
  const code = String(body.code ?? '');
  if (!/^[0-9a-f-]{36}$/.test(challengeId) || !/^\d{6}$/.test(code)) return json({ error: 'invalid_input' }, 400);

  const { data: c } = await admin
    .from('employer_email_verifications')
    .select('*')
    .eq('id', challengeId)
    .eq('user_id', userId)
    .maybeSingle();
  if (!c) return json({ error: 'not_found' }, 404);

  const state = challengeState(c);
  if (state !== 'open') return json({ error: state }, 400);

  const result = await checkCode(code, c, OTP_SECRET, async (id, attempts) => {
    const { data, error } = await admin
      .from('employer_email_verifications')
      .update({ attempts: attempts + 1 })
      .eq('id', id)
      .eq('attempts', attempts)
      .select('id');
    if (error) throw error;
    return (data?.length ?? 0) > 0;
  });
  if (result === 'try_again') return json({ error: 'try_again' }, 409);
  if (result === 'wrong_code') return json({ error: 'wrong_code' }, 400);

  const now = new Date().toISOString();
  const { data: consumed } = await admin
    .from('employer_email_verifications')
    .update({ consumed_at: now })
    .eq('id', c.id)
    .is('consumed_at', null)
    .select('id');
  if (!consumed?.length) return json({ error: 'already_used' }, 400);

  return json(await joinCompany(userId, c.domain, c.org_name, c.work_email));
}

/**
 * Creates the company (or joins it if its domain is already verified).
 * An existing company is never changed here: later verifiers join it as recruiters,
 * so nobody can take over a company someone else set up.
 */
async function joinCompany(userId: string, domain: string, orgName: string, workEmail: string) {
  const now = new Date().toISOString();
  const c = { domain, org_name: orgName, work_email: workEmail };
  let { data: org } = await admin.from('organizations').select('id, created_by').eq('website_domain', c.domain).maybeSingle();
  if (!org) {
    const inserted = await admin
      .from('organizations')
      .insert({ name: c.org_name, website_domain: c.domain, verified_at: now, verification_method: 'email_otp', created_by: userId })
      .select('id, created_by')
      .single();
    if (inserted.error?.code === '23505') {
      // Another verifier created it at the same moment.
      ({ data: org } = await admin.from('organizations').select('id, created_by').eq('website_domain', c.domain).single());
    } else if (inserted.error) {
      throw inserted.error;
    } else {
      org = inserted.data;
    }
  }
  if (!org) throw new Error('organization_lookup_failed');

  const role = org.created_by === userId ? 'owner' : 'recruiter';
  const { error: memErr } = await admin
    .from('org_members')
    .upsert({ org_id: org.id, user_id: userId, role, work_email: c.work_email }, { onConflict: 'org_id,user_id' });
  if (memErr) throw memErr;

  return { verified: true, organization_id: org.id, role };
}

/** How recent the sign-in by a code or link sent to the email must be, for it to prove the email. */
const EMAIL_SIGN_IN_MAX_AGE_S = 60 * 60;

/**
 * True only when this session began with a code or link sent to the account's email, within the
 * hour. A confirmed email alone isn't proof (a project may confirm emails without sending
 * anything), and a phone code is an "otp" too, so accounts with a phone take the code path.
 */
async function signedInByEmail(req: Request, user: User): Promise<boolean> {
  if (!user.email || !user.email_confirmed_at || user.phone) return false;
  const token = req.headers.get('Authorization')?.replace(/^Bearer\s+/i, '') ?? '';
  const { data, error } = await admin.auth.getClaims(token);
  if (error || data?.claims?.sub !== user.id) return false;
  const amr = (data.claims as { amr?: { method?: string; timestamp?: number }[] }).amr ?? [];
  const now = Date.now() / 1000;
  return amr.some((m) => (m.method === 'otp' || m.method === 'magiclink') && typeof m.timestamp === 'number' && now - m.timestamp < EMAIL_SIGN_IN_MAX_AGE_S);
}

async function signedInEmail(req: Request, user: User, body: Record<string, unknown>) {
  const companyName = String(body.company_name ?? '').trim().slice(0, 120);
  const website = String(body.website ?? '').slice(0, 200);
  if (companyName.length < 2) return json({ error: 'invalid_company_name' }, 400);
  // The portal then sends a code to the work email instead (action "send").
  if (!(await signedInByEmail(req, user))) return json({ error: 'needs_code' }, 400);

  const { data: blocked } = await admin.from('blocked_email_domains').select('domain');
  const check = checkWorkEmail(user.email ?? '', website, (blocked ?? []).map((r) => r.domain as string));
  if (!check.ok) return json({ error: check.reason }, 400);
  return json(await joinCompany(user.id, check.domain, companyName, check.email));
}
