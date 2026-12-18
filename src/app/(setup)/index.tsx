import { PhoneEntry } from '@/features/auth/phone-entry';

/** Google / Apple / email users add and verify a mobile number before continuing. */
export default function AddPhoneScreen() {
  return <PhoneEntry mode="link" verifyPath="/(setup)/verify" />;
}
