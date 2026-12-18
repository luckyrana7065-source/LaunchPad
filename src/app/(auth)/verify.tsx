import { useLocalSearchParams } from 'expo-router';
import { OtpVerify } from '@/features/auth/otp-verify';

export default function VerifyScreen() {
  const { phone } = useLocalSearchParams<{ phone: string }>();
  return <OtpVerify mode="signin" phone={String(phone ?? '')} />;
}
