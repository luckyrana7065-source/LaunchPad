import * as AppleAuthentication from 'expo-apple-authentication';
import { makeRedirectUri } from 'expo-auth-session';
import * as Crypto from 'expo-crypto';
import * as WebBrowser from 'expo-web-browser';
import { Platform } from 'react-native';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { clearUserDrafts, pruneDrafts } from '@/lib/drafts';
import { assertConfigured, supabase } from '@/lib/supabase';
import { clearAllReminders } from '@/features/jobs/reminders';
import { draftKey as quizDraftKey } from '@/features/onboarding/quiz/draft';
import { invokeFunction } from '@/lib/functions';
import { forgetAnswers } from '@/lib/kept-answers';
import { throwIfError, withRetry } from '@/lib/retry';
import { requireUserId } from '@/lib/session';
import { removeSaved } from '@/lib/store/saved';
import { runningBanners } from '@/features/banners/api';
import { myFitInput, myGoal } from '@/features/career/api';
import { clearInterviewCaches, myRoundsLeft, mySessions } from '@/features/interview/api';
import { clearJobCache, myJobs } from '@/features/jobs/api';
import { fitChecks, openJobs } from '@/features/jobs/open-jobs';
import { myResumes } from '@/features/resume/api';
import { clearSprintCaches, myBadges, mySkillGaps, mySprints, myStreak } from '@/features/sprints/api';

WebBrowser.maybeCompleteAuthSession();

const redirectTo = makeRedirectUri({ scheme: 'naukriswitch', path: 'auth/callback' });

function fail(error: unknown): never {
  throw error;
}

// ---------- Phone OTP ----------

/** Sends an SMS code. Creates the account on first use. */
export async function sendPhoneOtp(phoneE164: string) {
  assertConfigured();
  await withRetry(async () => throwIfError(await supabase.auth.signInWithOtp({ phone: phoneE164 })));
}

export async function verifyPhoneOtp(phoneE164: string, token: string) {
  assertConfigured();
  const { error } = await supabase.auth.verifyOtp({ phone: phoneE164, token, type: 'sms' });
  if (error) fail(error);
}

/** For users who signed in with Google / Apple / email: attach a phone to the same account. */
export async function sendLinkPhoneOtp(phoneE164: string) {
  assertConfigured();
  await withRetry(async () => throwIfError(await supabase.auth.updateUser({ phone: phoneE164 })));
}

export async function verifyLinkPhoneOtp(phoneE164: string, token: string) {
  assertConfigured();
  const { error } = await supabase.auth.verifyOtp({ phone: phoneE164, token, type: 'phone_change' });
  if (error) fail(error);
}

// ---------- Email code (how people sign in) ----------

/** Emails a 6-digit code. Creates the account on first use. */
export async function sendEmailCode(email: string) {
  assertConfigured();
  await withRetry(async () => throwIfError(await supabase.auth.signInWithOtp({ email, options: { shouldCreateUser: true, emailRedirectTo: redirectTo } })));
}

export async function verifyEmailCode(email: string, token: string) {
  assertConfigured();
  const { error } = await supabase.auth.verifyOtp({ email, token, type: 'email' });
  if (error) fail(error);
}

// ---------- Email + password (only the store reviewers' demo account) ----------

export async function signUpWithEmail(email: string, password: string, fullName: string) {
  assertConfigured();
  const { data, error } = await supabase.auth.signUp({
    email,
    password,
    options: { emailRedirectTo: redirectTo, data: { full_name: fullName } },
  });
  if (error) fail(error);
  // Supabase returns a user with no identities when the email is already registered
  // (it avoids revealing that to attackers, but we can tell the real user politely).
  return { needsEmailConfirmation: !data.session };
}

export async function signInWithEmail(email: string, password: string) {
  assertConfigured();
  const { error } = await supabase.auth.signInWithPassword({ email, password });
  if (error) fail(error);
}

export async function sendPasswordReset(email: string) {
  assertConfigured();
  const { error } = await supabase.auth.resetPasswordForEmail(email, { redirectTo });
  if (error) fail(error);
}

// ---------- Google / Apple ----------

/** Browser-based OAuth with PKCE. Returns false if the user closed the browser. */
async function oauth(provider: 'google' | 'apple'): Promise<boolean> {
  assertConfigured();
  if (Platform.OS === 'web') {
    const { error } = await supabase.auth.signInWithOAuth({ provider, options: { redirectTo: window.location.origin } });
    if (error) fail(error);
    return true;
  }
  const { data, error } = await supabase.auth.signInWithOAuth({
    provider,
    options: { redirectTo, skipBrowserRedirect: true },
  });
  if (error) fail(error);
  // Development only: where the browser will come back to, and why it might not. Supabase sends the
  // browser to its Site URL (the website) when the address isn't allowed (Auth > URL Configuration >
  // Redirect URLs). It never allows an address with an IP number in it, except 127.0.0.1, whatever
  // that list says: Expo Go on the Wi-Fi uses exactly that (exp://192.168.x.x:8081/--/auth/callback).
  if (__DEV__) {
    const back = new URL(data.url).searchParams.get('redirect_to') ?? redirectTo;
    const usesIp = /^[a-z][a-z0-9+.-]*:\/\/(?!127\.)\d{1,3}(\.\d{1,3}){3}(:\d+)?(\/|$)/i.test(back);
    console.warn(
      usesIp
        ? `[auth] ${provider} sign-in can't come back to Expo Go here: its address (${back}) has your computer's IP number in it, and Supabase never accepts those, so it will open naukriswitch.com. In Expo Go, sign in with the email code; test ${provider} in a test build (docs/launch-checklist.md, Stage 7).`
        : `[auth] ${provider} sign-in returns to: ${back}\nIf the browser opens naukriswitch.com instead of the app, add this exact address in Supabase → Authentication → URL Configuration → Redirect URLs.`,
    );
  }
  const result = await WebBrowser.openAuthSessionAsync(data.url, redirectTo);
  if (result.type !== 'success') return false;

  const params = new URL(result.url).searchParams;
  const oauthError = params.get('error_description') ?? params.get('error');
  if (oauthError) fail(Object.assign(new Error(oauthError), { code: 'provider_disabled' }));
  const code = params.get('code');
  if (!code) fail(new Error('missing_oauth_code'));
  const { error: exErr } = await supabase.auth.exchangeCodeForSession(code);
  if (exErr) fail(exErr);
  return true;
}

export const signInWithGoogle = () => oauth('google');

/**
 * iOS uses the native Apple sheet with a hashed nonce (prevents token replay);
 * Android and web fall back to the browser flow.
 */
export async function signInWithApple(): Promise<boolean> {
  if (Platform.OS !== 'ios') return oauth('apple');
  assertConfigured();
  const rawNonce = Crypto.randomUUID() + Crypto.randomUUID();
  const hashedNonce = await Crypto.digestStringAsync(Crypto.CryptoDigestAlgorithm.SHA256, rawNonce);
  try {
    const cred = await AppleAuthentication.signInAsync({
      requestedScopes: [AppleAuthentication.AppleAuthenticationScope.FULL_NAME, AppleAuthentication.AppleAuthenticationScope.EMAIL],
      nonce: hashedNonce,
    });
    if (!cred.identityToken) fail(new Error('missing_identity_token'));
    const { error } = await supabase.auth.signInWithIdToken({ provider: 'apple', token: cred.identityToken, nonce: rawNonce });
    if (error) fail(error);
    // Apple only shares the name on the very first sign-in, so save it now.
    const fullName = [cred.fullName?.givenName, cred.fullName?.familyName].filter(Boolean).join(' ');
    if (fullName) await supabase.auth.updateUser({ data: { full_name: fullName } });
    return true;
  } catch (e) {
    if ((e as { code?: string }).code === 'ERR_REQUEST_CANCELED') return false;
    throw e;
  }
}

// ---------- Session ----------

/**
 * Drafts on this phone are kept on purpose: signing back in as the same person brings back unsent notes
 * and unsaved edits, and another account can't read them (keys carry the user id). Expired ones go now.
 * See docs/offline-drafts.md.
 */
export async function signOut() {
  // Revokes the session on the server when online. Offline or on a server error supabase-js returns
  // the error and keeps the session, so sign out on this phone anyway: never leave the person signed in.
  const { error } = await supabase.auth.signOut();
  if (error) await supabase.auth.signOut({ scope: 'local' });
  await forgetLists();
  await pruneDrafts().catch(() => 0);
  // Reminders name the person's jobs: they must not fire for whoever signs in next.
  await clearAllReminders();
}

const DELETE_TIMEOUT_MS = 30_000;

export async function deleteAccount() {
  assertConfigured();
  const userId = await requireUserId();
  const { error } = await invokeFunction('delete-account', { body: { confirm: 'DELETE' }, timeout: DELETE_TIMEOUT_MS });
  if (error) fail(error);
  // The account is gone: delete everything of theirs kept on this phone too.
  await clearUserDrafts(userId);
  await AsyncStorage.removeItem(quizDraftKey(userId)).catch(() => {});
  await clearAllReminders();
  await forgetLists();
  await supabase.auth.signOut({ scope: 'local' });
}

/**
 * Everything the app holds about the signed-in person. Naming the lists here also loads the files
 * they are in, so every list kept on the phone is known before the copies are read at launch.
 */
const lists = [myJobs, openJobs, fitChecks, myResumes, myGoal, myFitInput, myStreak, mySkillGaps, myBadges, mySprints, mySessions, myRoundsLeft, runningBanners];

/** Nothing of theirs may show for whoever signs in next, or stay behind on the phone. */
export async function forgetLists() {
  lists.forEach((list) => list.clear());
  clearJobCache();
  clearSprintCaches();
  clearInterviewCaches();
  forgetAnswers();
  await removeSaved();
}

/**
 * The session ended without "Sign out" here: revoked, expired for good, or signed out on another
 * device or tab. Nothing of theirs may stay on screen, or remind whoever signs in next.
 */
export function forgetPerson() {
  void forgetLists();
  void clearAllReminders();
}
