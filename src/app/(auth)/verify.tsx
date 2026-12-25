import { useLocalSearchParams } from 'expo-router';
import { OtpVerify } from '@/features/auth/otp-verify';

/** The sign-in code: by email (the usual way), or by SMS while phone sign-in is on. */
export default function VerifyScreen() {
  const { phone, email } = useLocalSearchParams<{ phone?: string; email?: string }>();
  return email ? <OtpVerify mode="signin" email={String(email)} /> : <OtpVerify mode="signin" phone={String(phone ?? '')} />;
}
