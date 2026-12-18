import { useLocalSearchParams } from 'expo-router';
import { OtpVerify } from '@/features/auth/otp-verify';

export default function VerifyLinkedPhoneScreen() {
  const { phone } = useLocalSearchParams<{ phone: string }>();
  return <OtpVerify mode="link" phone={String(phone ?? '')} />;
}
