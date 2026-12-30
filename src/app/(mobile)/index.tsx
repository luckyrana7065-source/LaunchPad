import { MobileEntry } from '@/features/auth/mobile-entry';

/** Once after sign-in: a mobile number for account and support contact, or Skip. */
export default function AddMobileScreen() {
  return <MobileEntry mode="ask" />;
}
