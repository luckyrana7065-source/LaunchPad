import { Redirect } from 'expo-router';

/** Landing route for OAuth / email-confirmation deep links; the auth guard takes it from here. */
export default function AuthCallback() {
  return <Redirect href="/" />;
}
