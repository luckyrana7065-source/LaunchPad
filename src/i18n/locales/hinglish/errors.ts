import type en from '../en/errors';
import type { Messages } from '../../types';

/** Hinglish strings for the "errors" namespace. Must have exactly the keys of en/errors.ts (checked by tsc). */
const errors: Messages<typeof en> = {
  friendly: {
    invalidCredentials: 'Ye email aur password match nahi karte. Phir try karein ya password reset karein.',
    emailNotConfirmed: 'Pehle apna email confirm karein. Link ke liye apna inbox check karein.',
    accountExists: 'Is email se account pehle se bana hai. Sign in karke dekhein.',
    phoneExists: 'Ye number pehle se kisi aur account se juda hai.',
    otpExpired: 'Ye code galat hai ya expire ho gaya hai. Check karein ya naya code mangayein.',
    tooManySms: 'Bahut saare codes bheje ja chuke hain. Kuch minute rukkar phir try karein.',
    tooManyEmails: 'Bahut saare emails bheje ja chuke hain. Kuch minute rukkar phir try karein.',
    tooManyRequests: 'Bahut zyada koshishein ho gayi hain. Ek minute rukkar phir try karein.',
    weakPassword: 'Mazboot password chunein: kam se kam 8 characters, letters aur numbers ke saath.',
    smsFailed: 'SMS nahi ja paya. Number check karke phir try karein.',
    validationFailed: 'Kuch details galat lag rahi hain. Check karke phir try karein.',
    sessionExpired: 'Aapka session expire ho gaya hai. Phir se sign in karein.',
    providerDisabled: 'Ye sign-in option abhi available nahi hai. Koi aur option try karein.',
    notConfigured: 'App abhi apne server se connect nahi hai. Baad mein phir try karein.',
    offline: 'Lagta hai aap offline hain. Apna connection check karke phir try karein.',
    server: 'Hamare servers mein abhi thodi dikkat hai. Thodi der baad phir try karein.',
    generic: 'Kuch gadbad ho gayi. Phir try karein.',
  },
  validation: {
    phoneLength: 'Sahi {{digits}}-digit {{country}} mobile number daalein',
    phoneIndiaPrefix: 'Indian mobile numbers 6, 7, 8 ya 9 se shuru hote hain',
    emailTooLong: 'Email bahut lamba hai',
    emailInvalid: 'Sahi email address daalein',
    passwordMin: 'Kam se kam 8 characters rakhein',
    passwordMax: 'Zyada se zyada 72 characters rakhein',
    passwordLetter: 'Kam se kam ek letter daalein',
    passwordNumber: 'Kam se kam ek number daalein',
    nameRequired: 'Apna naam daalein',
    nameTooLong: 'Naam bahut lamba hai',
    nameLetters: 'Sirf letters use karein',
    otpDigits: '6-digit code daalein',
    invalid: 'Ye value sahi nahi hai',
  },
};

export default errors;
