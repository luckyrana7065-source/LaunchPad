import { PhoneEntry } from '@/features/auth/phone-entry';

export default function PhoneScreen() {
  return <PhoneEntry mode="signin" verifyPath="/(auth)/verify" />;
}
