/** English strings for the "ats" namespace. English is the source of truth: add keys here first. */
const ats = {
  grade: {
    ats_ready: 'ATS-ready',
    good: 'Good',
    needs_work: 'Needs work',
  },
  category: {
    keywords: 'Keywords',
    content: 'Bullets & wording',
    sections: 'Sections',
    contact: 'Contact details',
    length: 'Length',
    parse: 'Parsing & dates',
  },
  // One entry per check id: checks.<id>.label and its tips.
  checks: {
    contact: {
      name: {
        label: 'Full name',
        tip: 'Add your full name at the top, as it appears on your documents.',
      },
      email: {
        label: 'Valid email',
        tipInvalid: '“{{email}}” doesn’t look like a valid email. Use a simple one like firstname.lastname@gmail.com.',
        tipMissing: 'Add an email address. ATS forms and recruiters both need it.',
      },
      phone: {
        label: 'Phone number',
        tipInvalid: 'Write your phone as a 10-digit mobile number, e.g. +91 98765 43210.',
        tipMissing: 'Add a mobile number. Most Indian recruiters call before they email.',
      },
      location: {
        label: 'City',
        tip: 'Add your city (e.g. “Pune, Maharashtra”). Recruiters filter candidates by location.',
      },
      links: {
        label: 'LinkedIn or portfolio link',
        tip: 'Add your LinkedIn profile, or a GitHub / portfolio link that shows your work.',
      },
    },
    sections: {
      headline: {
        label: 'Target job title',
        tipMissing: 'Add the job title you are targeting (e.g. “Data Analyst”) under your name. ATS searches match on job titles.',
        tipLong: 'Shorten your headline to the job title ({{words}} words now; aim for {{max}} or fewer).',
      },
      summary: {
        label: 'Short summary (2–4 sentences)',
        tipMissing: 'Add a 2–4 sentence summary: who you are, your strongest skills, and one result you are proud of.',
        tipShort_one: 'Your summary is {{count}} word. Grow it to {{min}}–{{max}} words with your top skills and one result.',
        tipShort_other: 'Your summary is {{count}} words. Grow it to {{min}}–{{max}} words with your top skills and one result.',
        tipLong: 'Your summary is {{words}} words. Cut it to {{max}} or fewer. Recruiters skim it in seconds.',
        tipSentences: 'Write your summary as 2–4 full sentences (it has {{sentences}} now).',
      },
      experience: {
        label: 'Experience or projects',
        tipNoneFresher: 'Add at least two projects or an internship. For freshers, projects are your experience.',
        tipNone: 'Add your work experience with what you achieved in each role.',
        tipNoBullets: 'Add bullet points under your roles and projects. An ATS reads the bullets, not just the titles.',
        tipMore: 'Add one more project or internship with 2–4 bullets, so recruiters see a pattern of work.',
      },
      education: {
        label: 'Education',
        tipIncomplete: 'Fill in both the degree (e.g. B.Tech) and the institution for your education.',
        tipMissing: 'Add your education: degree, college and graduation year. Many Indian employers filter on it.',
      },
    },
    skills: {
      count: {
        label: 'Skills list (6+, grouped)',
        tipFew: 'List at least {{min}} skills (you have {{have}}): tools, technical skills and a few soft skills.',
        tipGroup: 'Split your skills into groups such as “Languages”, “Tools” and “Soft skills”, so they are easy to scan.',
        tipLabel: 'Give each skills group a short label, like “Tools” or “Languages”.',
      },
    },
    bullets: {
      count: {
        label: '2–6 bullets per role',
        unnamed: 'One entry',
        tipTooMany: '“{{name}}” has {{bullets}} bullets. Keep the best {{max}} or fewer.',
        tipTooFew_one: '“{{name}}” has {{count}} bullet. Give every role and project {{min}}–{{max}}.',
        tipTooFew_other: '“{{name}}” has {{count}} bullets. Give every role and project {{min}}–{{max}}.',
      },
      verbs: {
        label: 'Bullets start with action verbs',
        tip_one: '{{count}} of {{total}} bullets doesn’t start with an action verb. Start with words like Built, Led, Reduced, Analysed. E.g. rewrite “{{example}}”.',
        tip_other: '{{count}} of {{total}} bullets don’t start with an action verb. Start with words like Built, Led, Reduced, Analysed. E.g. rewrite “{{example}}”.',
        tipSingle: 'Your only bullet doesn’t start with an action verb. Start with words like Built, Led, Reduced, Analysed. E.g. rewrite “{{example}}”.',
      },
      metrics: {
        label: 'Bullets show numbers',
        tip_one: '{{count}} of {{total}} bullets has no number. Add a result: % growth, ₹ saved, time cut, users or records handled. E.g. “{{example}}”.',
        tip_other: '{{count}} of {{total}} bullets have no number. Add a result: % growth, ₹ saved, time cut, users or records handled. E.g. “{{example}}”.',
        tipSingle: 'Your only bullet has no number. Add a result: % growth, ₹ saved, time cut, users or records handled. E.g. “{{example}}”.',
      },
      length: {
        label: 'Bullets are 8–35 words',
        tip_one: '{{count}} of {{total}} bullets is too short or too long. Aim for {{min}}–{{max}} words: action, what you did, result. E.g. “{{example}}”.',
        tip_other: '{{count}} of {{total}} bullets are too short or too long. Aim for {{min}}–{{max}} words: action, what you did, result. E.g. “{{example}}”.',
        tipSingle: 'Your only bullet is too short or too long. Aim for {{min}}–{{max}} words: action, what you did, result. E.g. “{{example}}”.',
      },
      pronouns: {
        label: 'No “I” or “my”',
        tip_one: '{{count}} of {{total}} bullets uses “I” or “my”. Drop them and start with the verb. E.g. “{{example}}”.',
        tip_other: '{{count}} of {{total}} bullets use “I” or “my”. Drop them and start with the verb. E.g. “{{example}}”.',
        tipSingle: 'Your only bullet uses “I” or “my”. Drop them and start with the verb. E.g. “{{example}}”.',
      },
      weak: {
        label: 'No “responsible for”',
        tip_one: '{{count}} of {{total}} bullets uses phrases like “responsible for” or “worked on”. Say what you achieved instead. E.g. “{{example}}”.',
        tip_other: '{{count}} of {{total}} bullets use phrases like “responsible for” or “worked on”. Say what you achieved instead. E.g. “{{example}}”.',
        tipSingle: 'Your only bullet uses phrases like “responsible for” or “worked on”. Say what you achieved instead. E.g. “{{example}}”.',
      },
      tipEmpty: 'Add 2–4 bullet points under each role or project first.',
    },
    content: {
      cliches: {
        label: 'No empty buzzwords',
        tip: 'Replace “{{cliches}}” with proof: a result or example that shows it.',
        tipEmpty: 'Add your summary and bullets first, then we can check the wording.',
      },
    },
    parse: {
      symbols: {
        label: 'No emoji or icon symbols',
        tip_one: 'Remove emoji and icon symbols (★, ✓, ➤) from {{count}} place. Some ATSs turn them into “?” or drop the line.',
        tip_other: 'Remove emoji and icon symbols (★, ✓, ➤) from {{count}} places. Some ATSs turn them into “?” or drop the line.',
      },
      caps: {
        label: 'No ALL-CAPS paragraphs',
        tip_one: 'Rewrite {{count}} paragraph in normal sentence case. ALL CAPS reads as shouting and can confuse section detection.',
        tip_other: 'Rewrite {{count}} paragraphs in normal sentence case. ALL CAPS reads as shouting and can confuse section detection.',
      },
      tipEmpty: 'Add your summary and bullets first, then we can check how parsers read them.',
    },
    dates: {
      valid: {
        label: 'Dates are complete',
        tipEmpty: 'Add dates to your roles and education (e.g. Jun 2024 – Present, or just 2022 – 2025).',
        tip_one: '{{count}} entry has a missing or impossible date (no year, or start after end). Parsers use dates to count your experience.',
        tip_other: '{{count}} entries have a missing or impossible date (no year, or start after end). Parsers use dates to count your experience.',
      },
      order: {
        label: 'Newest first',
        tipEmpty: 'Add your experience and education, newest first.',
        tipExperience: 'List your experience newest first: current or latest at the top.',
        tipEducation: 'List your education newest first: current or latest at the top.',
      },
    },
    length: {
      words: {
        label: 'Right length',
        tipShort_one: 'Your résumé has about {{count}} word. Aim for {{min}}–{{max}}: add projects, results and skills.',
        tipShort_other: 'Your résumé has about {{count}} words. Aim for {{min}}–{{max}}: add projects, results and skills.',
        tipLong: 'Your résumé has about {{words}} words. Trim it to {{max}} or fewer: cut older or weaker bullets.',
        tipLongOnePage: 'Your résumé has about {{words}} words. Trim it to {{max}} or fewer so it fits on one page: cut older or weaker bullets.',
      },
    },
    keywords: {
      coverage: {
        label: 'Keywords recruiters search for',
        tipTarget_one: 'Your résumé has {{have}} of {{count}} keyword for this job. Add the ones you genuinely have, such as {{examples}}, to your skills and bullets.',
        tipTarget_other: 'Your résumé has {{have}} of {{count}} keywords for this job. Add the ones you genuinely have, such as {{examples}}, to your skills and bullets.',
        tipNoTarget_one:
          'We found {{count}} searchable skill in your résumé. Name at least {{target}} specific tools and skills (e.g. Excel, SQL, Canva), or pick a target job to check its keywords.',
        tipNoTarget_other:
          'We found {{count}} searchable skills in your résumé. Name at least {{target}} specific tools and skills (e.g. Excel, SQL, Canva), or pick a target job to check its keywords.',
      },
    },
  },
  panel: {
    headlineReady: 'Your résumé is ready for ATS screening.',
    headlineGap_one: '{{count}} more point to ATS-ready.',
    headlineGap_other: '{{count}} more points to ATS-ready.',
    summaryA11y: 'ATS score {{score}} out of 100, {{grade}}. {{headline}}',
    checkingA11y: 'Checking your ATS score',
    points: '{{points}}/{{weight}}',
    checkPassedA11y_one: '{{label}}: passed, {{points}} of {{count}} point.',
    checkPassedA11y_other: '{{label}}: passed, {{points}} of {{count}} points.',
    checkFailingA11y_one: '{{label}}: needs work, {{points}} of {{count}} point. {{tip}}',
    checkFailingA11y_other: '{{label}}: needs work, {{points}} of {{count}} points. {{tip}}',
    gain: '+{{points}}',
    fixA11y: '{{action}}: {{label}}',
    deltaUpA11y_one: 'Score up {{count}} point, now {{score}}.',
    deltaUpA11y_other: 'Score up {{count}} points, now {{score}}.',
    deltaDownA11y_one: 'Score down {{count}} point, now {{score}}.',
    deltaDownA11y_other: 'Score down {{count}} points, now {{score}}.',
    missing: 'Missing ({{n}})',
    missingTapToAdd: 'Missing ({{n}}) · tap to add',
    missingKeywordA11y: 'Missing keyword {{keyword}}. Add it',
    found: 'Found ({{n}})',
    foundA11y: 'Keywords found: {{keywords}}',
    badge: 'ATS {{score}}',
    badgeA11y: 'ATS score {{score}}, {{grade}}',
    ringCaption: 'ATS',
  },
  // What each tip's button does (see ats/fixes.ts fixActionKind).
  fix: {
    add_keyword: 'Add',
    add_link: 'Add link',
    fill_placeholder: 'Fill in',
    improve_bullets: 'Improve',
    write_summary: 'Write it for me',
    go_to_section: 'Go to {{section}}',
  },
  gaps: {
    title_one: '{{count}} blank to fill',
    title_other: '{{count}} blanks to fill',
    body: 'The AI left these where only you know the fact. Tap Fill in and type the real number or name.',
    itemA11y: 'Blank {{placeholder}} in: {{text}}',
    more_one: 'And {{count}} more.',
    more_other: 'And {{count}} more.',
  },
  addSkill: {
    title: 'Add “{{keyword}}” to…',
    subtitle: 'Only add skills you have used. Recruiters may ask about them.',
    bestFit: 'Best fit',
    count_one: '{{count}} skill',
    count_other: '{{count}} skills',
    full: 'Full',
    unnamed: 'Group {{n}}',
    newGroup: 'New group: {{label}}',
    choiceA11y: 'Add to {{group}}. {{hint}}',
  },
  link: {
    sites: { linkedin: 'LinkedIn', github: 'GitHub' },
    siteA11y: 'Which profile?',
    label: 'Your {{site}} link',
    placeholder: {
      linkedin: 'linkedin.com/in/your-name',
      github: 'github.com/your-name',
    },
    hint: 'Paste the link, or type just your username.',
    add: 'Add link',
    errors: {
      empty: 'Type your {{site}} link or username.',
      invalid: 'That doesn’t look like a profile link. Try linkedin.com/in/your-name.',
      wrong_site: 'That isn’t a {{site}} link. Check the site, or switch above.',
    },
  },
} as const;

export default ats;
