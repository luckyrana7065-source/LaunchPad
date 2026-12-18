import { useState } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';
import Animated, { FadeIn, FadeInDown, LinearTransition } from 'react-native-reanimated';
import { Button } from '@/components/ui/button';
import { ErrorBanner } from '@/components/ui/error-banner';
import { haptic } from '@/components/ui/haptics';
import { Screen } from '@/components/ui/screen';
import { Text } from '@/components/ui/text';
import { TextField } from '@/components/ui/text-field';
import { sendPasswordReset, signInWithEmail, signUpWithEmail } from '@/auth/auth-actions';
import { toFriendlyError } from '@/lib/errors';
import { emailSchema, firstError, nameSchema, passwordSchema } from '@/lib/validation';
import { radius, spacing } from '@/theme/tokens';
import { useTheme } from '@/theme/use-theme';

type Mode = 'signin' | 'signup';

export function EmailAuth() {
  const { colors } = useTheme();
  const [mode, setMode] = useState<Mode>('signin');
  const [name, setName] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [errors, setErrors] = useState<Record<string, string | null>>({});
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);

  function validate(): boolean {
    const next = {
      name: mode === 'signup' ? firstError(nameSchema, name) : null,
      email: firstError(emailSchema, email),
      // Sign-in only checks it's filled: old passwords may predate today's rules.
      password: mode === 'signup' ? firstError(passwordSchema, password) : password ? null : 'Enter your password',
    };
    setErrors(next);
    return !Object.values(next).some(Boolean);
  }

  async function submit() {
    setError(null);
    setNotice(null);
    if (!validate()) return haptic.error();
    setLoading(true);
    try {
      const cleanEmail = emailSchema.parse(email);
      if (mode === 'signin') {
        await signInWithEmail(cleanEmail, password);
      } else {
        const { needsEmailConfirmation } = await signUpWithEmail(cleanEmail, password, name.trim());
        if (needsEmailConfirmation) {
          haptic.success();
          setNotice(`We sent a confirmation link to ${cleanEmail}. Open it on this phone to continue.`);
        }
      }
    } catch (e) {
      haptic.error();
      setError(toFriendlyError(e).message);
    } finally {
      setLoading(false);
    }
  }

  async function forgot() {
    setError(null);
    const emailErr = firstError(emailSchema, email);
    if (emailErr) return setErrors((p) => ({ ...p, email: 'Enter your email above, then tap “Forgot password?”' }));
    try {
      await sendPasswordReset(emailSchema.parse(email));
    } catch {
      // Same message either way, so nobody can test which emails are registered.
    }
    setNotice('If an account exists for that email, a reset link is on its way.');
  }

  return (
    <Screen footer={<Button title={mode === 'signin' ? 'Sign in' : 'Create account'} onPress={submit} loading={loading} testID="email-submit" />}>
      <Animated.View entering={FadeInDown.duration(400)} style={{ gap: 8 }}>
        <Text variant="title">{mode === 'signin' ? 'Welcome back' : 'Create your account'}</Text>
        <Text muted>{mode === 'signin' ? 'Sign in with your email and password.' : 'It takes less than a minute.'}</Text>
      </Animated.View>

      <View style={[styles.tabs, { backgroundColor: colors.surfaceAlt }]} accessibilityRole="tablist">
        {(['signin', 'signup'] as const).map((m) => (
          <Pressable
            key={m}
            onPress={() => {
              setMode(m);
              setErrors({});
              setError(null);
              setNotice(null);
            }}
            accessibilityRole="tab"
            accessibilityState={{ selected: mode === m }}
            style={[styles.tab, mode === m && { backgroundColor: colors.surface }]}
          >
            <Text variant="label" muted={mode !== m}>{m === 'signin' ? 'Sign in' : 'Sign up'}</Text>
          </Pressable>
        ))}
      </View>

      <ErrorBanner message={error} />
      {notice ? (
        <Animated.View entering={FadeIn} style={[styles.notice, { backgroundColor: colors.primarySoft }]}>
          <Text variant="label" color={colors.primary}>{notice}</Text>
        </Animated.View>
      ) : null}

      <Animated.View layout={LinearTransition.springify().damping(18)} style={{ gap: spacing.lg }}>
        {mode === 'signup' ? (
          <Animated.View entering={FadeInDown}>
            <TextField label="Full name" value={name} onChangeText={setName} error={errors.name} autoComplete="name" textContentType="name" placeholder="Asha Verma" maxLength={80} />
          </Animated.View>
        ) : null}
        <TextField
          label="Email"
          value={email}
          onChangeText={setEmail}
          error={errors.email}
          placeholder="you@example.com"
          keyboardType="email-address"
          autoCapitalize="none"
          autoCorrect={false}
          autoComplete="email"
          textContentType="emailAddress"
          maxLength={254}
        />
        <TextField
          label="Password"
          value={password}
          onChangeText={setPassword}
          error={errors.password}
          hint={mode === 'signup' ? 'At least 8 characters, with a letter and a number' : undefined}
          secureTextEntry={!showPassword}
          autoCapitalize="none"
          autoComplete={mode === 'signup' ? 'new-password' : 'current-password'}
          textContentType={mode === 'signup' ? 'newPassword' : 'password'}
          maxLength={72}
          onSubmitEditing={submit}
          prefix={null}
        />
        <View style={styles.row}>
          <Pressable onPress={() => setShowPassword((s) => !s)} accessibilityRole="button" hitSlop={8}>
            <Text variant="label" color={colors.primary}>{showPassword ? 'Hide password' : 'Show password'}</Text>
          </Pressable>
          {mode === 'signin' ? (
            <Pressable onPress={forgot} accessibilityRole="button" hitSlop={8}>
              <Text variant="label" color={colors.primary}>Forgot password?</Text>
            </Pressable>
          ) : null}
        </View>
      </Animated.View>
    </Screen>
  );
}

const styles = StyleSheet.create({
  tabs: { flexDirection: 'row', borderRadius: radius.md, padding: 4 },
  tab: { flex: 1, alignItems: 'center', paddingVertical: 10, borderRadius: radius.sm },
  notice: { borderRadius: radius.md, padding: spacing.md },
  row: { flexDirection: 'row', justifyContent: 'space-between' },
});
