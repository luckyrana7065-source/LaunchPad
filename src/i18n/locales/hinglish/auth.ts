import type en from '../en/auth';
import type { Messages } from '../../types';

/** Hinglish strings for the "auth" namespace. Must have exactly the keys of en/auth.ts (checked by tsc). */
const auth: Messages<typeof en> = {
  welcome: {
    headline: 'Dream job paayein, jaldi.',
    subtitle: 'Aapka personal AI career coach, pehle résumé se final interview tak.',
    pills: {
      careerPath: '🎯 Career path khojein',
      resumes: '📄 85+ ATS résumés',
      interviews: '🎤 AI mock interviews',
      sprints: '⚡ Roz ke skill sprints',
    },
    continuePhone: 'Mobile number se aage badhein',
    continueGoogle: 'Google se aage badhein',
    continueApple: 'Apple se aage badhein',
    continueEmail: 'Email se aage badhein',
    or: 'ya',
    legal: 'Aage badhne par ye confirm hota hai ki aapki umar kam se kam 16 saal hai aur aap hamari Terms aur Privacy Policy se sehmat hain.',
  },
  phone: {
    titleSignin: 'Aapka mobile number kya hai?',
    titleLink: 'Apna mobile number add karein',
    subtitleSignin: 'Sign in ke liye hum aapko 6-digit code SMS karenge. Password ki zaroorat nahi.',
    subtitleLink: 'Isse aapka account secure rehta hai aur interview reminders aate hain. Hum aapko ek code SMS karenge.',
    label: 'Mobile number',
    sendCode: 'Code bhejein',
    smsRates: 'Standard SMS charges lag sakte hain.',
  },
  country: {
    triggerLabel: 'Country code {{country}} plus {{dial}}. Badalne ke liye tap karein',
    title: 'Country chunein',
  },
  otp: {
    title: 'Code daalein',
    sentTo: 'Humne <bold>{{phone}}</bold> par 6-digit code bheja hai.',
    changeNumber: 'Number badlein',
    verify: 'Verify karein',
    tooManyWrong: 'Bahut baar galat code daala gaya. Phir try karne ke liye naya code mangayein.',
    resendIn: 'Code dobara bhejne ke liye {{time}} rukein',
    resend: 'Code dobara bhejein',
  },
  email: {
    titleSignin: 'Phir se swagat hai',
    titleSignup: 'Apna account banayein',
    subtitleSignin: 'Apne email aur password se sign in karein.',
    subtitleSignup: 'Isme ek minute se bhi kam lagta hai.',
    tabSignin: 'Sign in',
    tabSignup: 'Sign up',
    submitSignin: 'Sign in karein',
    submitSignup: 'Account banayein',
    nameLabel: 'Poora naam',
    namePlaceholder: 'Asha Verma',
    emailLabel: 'Email',
    emailPlaceholder: 'you@example.com',
    passwordLabel: 'Password',
    passwordHint: 'Kam se kam 8 characters, ek letter aur ek number ke saath',
    passwordRequired: 'Apna password daalein',
    showPassword: 'Password dikhayein',
    hidePassword: 'Password chhupayein',
    forgot: 'Password yaad nahi?',
    forgotNeedsEmail: 'Upar apna email daalein, phir “Password yaad nahi?” par tap karein',
    confirmSent: 'Humne {{email}} par confirmation link bheja hai. Aage badhne ke liye ise isi phone par kholein.',
    resetSent: 'Agar is email se koi account hai, to reset link bheja ja raha hai.',
  },
};

export default auth;
