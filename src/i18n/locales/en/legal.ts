/**
 * English strings for the consent screen, privacy notice and terms.
 * Written in plain language and reviewed by a lawyer (owner decision 7; reviewed 2027-01-01). After a
 * change to their meaning, set LEGAL_REVIEWED back to false until the lawyer has seen it.
 * Company details come from src/features/legal/entity.ts through {{placeholders}}.
 * When a document's meaning changes, bump POLICY_VERSION so everyone is asked again.
 */
const legal = {
  draftNote: 'Draft: not yet reviewed by a lawyer.',
  updated: 'Last updated {{date}}',
  links: {
    privacy: 'Privacy notice',
    terms: 'Terms of use',
  },
  consent: {
    title: 'Before we start',
    intro: 'Aspirole needs some of your details to coach you. Here’s the short version:',
    points: [
      'We use your profile, résumés and the jobs you scan only to run Aspirole for you.',
      'AI features send the text you’re working on to our AI provider to get suggestions. It isn’t used to train their models.',
      'We never sell your data or show it to employers without asking you.',
      'You can download or delete everything at any time in Settings.',
    ],
    readMore: 'Read the full documents:',
    adult: 'I’m 18 or older, and I agree to the Terms of use and Privacy notice.',
    choicesTitle: 'Your choices',
    choicesHint: 'You can change these any time in Settings > Privacy.',
    agree: 'Agree and continue',
    needAdult: 'Please tick the box to confirm you’re 18 or older and agree.',
    signOut: 'Not now, sign out',
  },
  export: {
    button: 'Download my data',
    hint: 'A file with everything Aspirole stores about you.',
    done: 'Your data is ready.',
    fileName: 'aspirole-my-data',
  },
  privacy: {
    title: 'Privacy notice',
    sections: [
      {
        heading: 'Who we are',
        paragraphs: [
          'Aspirole (“we”) is run by {{operator}}. {{operatorNote}} Under India’s Digital Personal Data Protection Act, 2023, we are the Data Fiduciary for the personal data you give us.',
          'Questions or complaints: our Grievance Officer, {{officer}}, at {{email}}.',
        ],
      },
      {
        heading: 'What we collect',
        paragraphs: [
          'Account: your name, email and how you sign in.',
          'Mobile number, if you give it: the number you type in after signing in or in Settings. We don’t check it with a code.',
          'Payments, if you buy Pro: the plan, the amount, the date and the payment’s reference. Never your card, bank or UPI details: our payment service handles those. The mobile number you type at checkout goes to the payment service for that payment only; we don’t keep it.',
          'Career profile: your quiz answers, interests, skills, education, experience and the role you’re aiming for.',
          'Résumés: everything you write or upload into the résumé builder.',
          'Jobs: the job posts you scan and how your applications are going: stage, dates, interview times, your notes, and a copy of the résumé you sent. Screenshots are read and then deleted; we keep only the job details taken from them. Interview and follow-up reminders are set on your phone and are not sent to us.',
          'AI use: how many times you used each AI feature, and whether it worked. Not what you wrote.',
          'AI feedback, if you give it: your thumbs up or down, the reason you picked, and whether you used a suggestion. Not what you wrote, unless you choose to share an example.',
          'Crash reports, if switched on: what went wrong in the app and the phone model. Never your name, contact details or résumé.',
          'Usage stats, unless you switch them off: which days you open the app and how often you use its features, kept with your account as daily counts, plus anonymous counts of screens and features. Never what you write, your contact details or your résumé.',
        ],
      },
      {
        heading: 'Why we use it',
        paragraphs: [
          'To run Aspirole for you: build and score résumés, match jobs, suggest career paths and track applications.',
          'To verify your email and keep accounts safe, including stopping misuse of free AI limits.',
          'To contact you about your account or a support request, by the mobile number you gave us. Never for marketing, and it is never shown to employers.',
          'To fix crashes and, unless you switch usage stats off, to learn which features help most and whether people come back. We only look at totals across everyone.',
          'To make the AI better: your feedback shows us where suggestions go wrong, so we can improve the instructions we give the AI.',
          'We don’t sell your data, use it for advertising, or show it to employers without your clear permission.',
        ],
      },
      {
        heading: 'AI features',
        paragraphs: [
          'When you use an AI feature, the text or screenshot you’re working on is sent to our AI provider, Anthropic (USA), to create suggestions. They process it for us only, and it is not used to train their models.',
          'AI can make mistakes. Suggestions never change your résumé until you accept them, and you can edit everything.',
          'When you mark a suggestion as unhelpful, you can choose to share that example (your text and the suggestion) to help us fix it. Sharing is off unless you tick it each time. Shared examples are read only by our team and our AI provider while improving the AI, and are deleted after {{exampleDays}} days.',
        ],
      },
      {
        heading: 'Who processes data for us',
        paragraphs: [
          'Supabase (database and sign-in, hosted in {{region}}), Anthropic (AI), Resend (sign-in code emails), Cashfree Payments (payments, if you buy Pro), Sentry (crash reports, if on), PostHog in the EU (usage stats, if on), and Apple or Google (if you sign in with them).',
          'Some of them process data outside India (for example in the USA or EU). We only use providers bound by contracts to protect it.',
        ],
      },
      {
        heading: 'How long we keep it',
        paragraphs: [
          'We keep your data while you have an account. When you delete your account, your data is erased straight away from our live systems and from backups within {{backupDays}} days.',
          'One thing is kept for 30 days after you delete your account: how many free uses you had that month, under a scrambled code made from your email (and phone number, if you sign in with one) that can’t be turned back into it. It stops free limits being claimed again by deleting the account and signing up again. If you sign up again with the same email within those 30 days, the uses count towards that month as before; otherwise the record is deleted after 30 days.',
          'Daily usage counts are deleted after 13 months, or with your account.',
          'Records of AI use and AI feedback are kept without anything linking them to you, so they no longer identify you. Shared examples are deleted with your account.',
          'Payment records (plan, amount, date, reference) are kept without anything linking them to you, as tax law requires.',
          'Notes and résumé changes that haven’t reached our servers yet (for example while you’re offline) are kept on your phone, for your account only, so they aren’t lost. They are deleted once saved, after 30 days, or when you delete your account.',
        ],
      },
      {
        heading: 'Your rights',
        paragraphs: [
          'See and download your data: Settings > Download my data.',
          'Correct it: edit your profile and résumés in the app, or write to us.',
          'Erase it: Settings > Delete my account.',
          'Change your choices: Settings > Privacy. To withdraw your agreement to this notice, delete your account.',
          'Nominate someone to act for you if you can’t: write to us.',
          'Complain: write to our Grievance Officer. We reply within {{replyDays}} days. If you’re not satisfied, you can complain to the Data Protection Board of India.',
        ],
      },
      {
        heading: 'Age',
        paragraphs: ['Aspirole is for people aged 18 or older. We don’t knowingly collect data from anyone younger.'],
      },
      {
        heading: 'Security',
        paragraphs: [
          'Data is encrypted on its way to and from our servers. Each account can only reach its own data, and your sign-in is stored encrypted on your phone.',
          'If a breach affects your data, we will tell you and the Data Protection Board as the law requires.',
        ],
      },
      {
        heading: 'Changes',
        paragraphs: ['If we change this notice in a way that matters, we’ll ask you to agree again in the app.'],
      },
    ],
  },
  terms: {
    title: 'Terms of use',
    sections: [
      {
        heading: 'About these terms',
        paragraphs: [
          'These terms are an agreement between you and Aspirole, which is run by {{operator}}. By using Aspirole you agree to them. {{operatorNote}}',
        ],
      },
      {
        heading: 'Who can use Aspirole',
        paragraphs: [
          'You must be 18 or older and use your own, accurate details. One account per person, with an email address you control.',
        ],
      },
      {
        heading: 'What Aspirole does',
        paragraphs: [
          'Aspirole gives career guidance: résumé building, ATS scores, job matching and suggestions. It does not promise you a job, an interview or a salary.',
          'ATS scores, fit scores and salary figures are estimates to help you decide. Employers use their own systems and judgement.',
        ],
      },
      {
        heading: 'Your content and AI suggestions',
        paragraphs: [
          'You own your résumés and everything you write. You allow us to store and process it only to run Aspirole for you.',
          'AI suggestions can be wrong. Check them before you use them, and only include things that are true about you. You are responsible for what you send to employers.',
        ],
      },
      {
        heading: 'Fair use',
        paragraphs: [
          'Don’t create fake or misleading résumés, use someone else’s details, try to get around free limits, copy Aspirole’s content in bulk, or interfere with the service.',
          'We may limit or close accounts that break these rules, and will tell you why where we can.',
        ],
      },
      {
        heading: 'Free and Pro plans',
        paragraphs: [
          'Aspirole is free with monthly limits on AI features, and Pro has higher ones. Both are listed on the Aspirole website, and they come back on the 1st of each month (India time). To keep the service fair for everyone, AI help on an account may also pause until the 1st if its AI use in a month is unusually heavy; everything that doesn’t need AI keeps working. Deleting your account and signing up again doesn’t reset the month’s free uses.',
          'Pro is a pass for 1 month (₹499) or 6 months (₹2,499), bought once on the Aspirole website. Prices include any tax due. Pro turns on as soon as the payment goes through, for the account you signed in with.',
          'A pass doesn’t renew by itself: nothing more is charged unless you buy again, and buying again adds the time on after your current Pro ends.',
          'Payments are final: we don’t refund a pass once it’s bought, including time you don’t use. If money left your account but Pro didn’t turn on, email us and we’ll turn it on. The full policy is on our website, under Payments and refunds. Nothing here limits a right you have under Indian law.',
        ],
      },
      {
        heading: 'Ending your account',
        paragraphs: ['You can delete your account any time in Settings. This erases your data as described in the Privacy notice.'],
      },
      {
        heading: 'Our responsibility',
        paragraphs: [
          'We work hard to keep Aspirole running and accurate, but we provide it “as is”. As far as the law allows, we are not responsible for decisions made by employers or for indirect losses.',
          'Nothing in these terms limits rights you have under Indian consumer law.',
        ],
      },
      {
        heading: 'Law and disputes',
        paragraphs: [
          'These terms are governed by the laws of India. Disputes go to the courts of {{city}}. Please contact us first at {{email}}: most problems can be fixed quickly.',
        ],
      },
      {
        heading: 'Changes',
        paragraphs: ['If we change these terms in a way that matters, we’ll ask you to agree again in the app.'],
      },
    ],
  },
} as const;

export default legal;
