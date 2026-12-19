import { EMPTY_RESUME, RESUME_TEMPLATES, type ResumeContent } from '@contracts/resume.ts';
import { escapeHtml, renderResumeHtml, resumeFileName } from './html';
import { buildDocModel, displayUrl, safeHref } from './model';

const ASHA: ResumeContent = {
  ...EMPTY_RESUME,
  contact: {
    fullName: 'Asha Verma',
    email: 'asha@example.com',
    phone: '+91 98765 43210',
    location: 'Pune, India',
    links: [
      { label: 'LinkedIn', url: 'https://www.linkedin.com/in/asha/' },
      { label: 'Evil', url: 'javascript:alert(1)' },
    ],
  },
  headline: 'Data Analyst',
  summary: 'Analyst who loves SQL & dashboards.',
  experience: [
    {
      title: 'Data Intern',
      company: 'Acme <Labs>',
      location: 'Remote',
      startDate: '2025-05',
      endDate: null,
      bullets: ['Built 12 dashboards in Power BI', '  '],
    },
  ],
  projects: [{ name: 'Sales forecaster', role: '', link: 'github.com/asha/sales', startDate: '', endDate: '', bullets: ['Cut error by 20%'] }],
  education: [{ institution: 'Pune University', degree: 'B.Com', field: 'Accounting', startDate: '2022-07', endDate: '2025-05', score: 'CGPA 8.4/10' }],
  skills: [{ label: 'Tools', items: ['Excel', 'SQL'] }, { label: 'Empty', items: [] }],
  certifications: [{ name: 'Google Data Analytics', issuer: 'Coursera', date: '2024-11' }],
  achievements: ['Top 5% in state olympiad'],
  languages: ['English', 'Hindi', 'Marathi'],
};

describe('escapeHtml', () => {
  it('escapes every HTML-significant character', () => {
    expect(escapeHtml(`<script>alert("x" & 'y')</script>\``)).toBe(
      '&lt;script&gt;alert(&quot;x&quot; &amp; &#39;y&#39;)&lt;/script&gt;&#96;',
    );
  });

  it('escapes user text everywhere in the document', () => {
    const evil = '<img src=x onerror=alert(1)>';
    const content: ResumeContent = {
      ...ASHA,
      contact: { ...ASHA.contact, fullName: evil, location: evil, links: [{ label: 'x', url: `https://x.com/"><script>` }] },
      headline: evil,
      summary: evil,
      experience: [{ ...ASHA.experience[0], title: evil, company: evil, bullets: [evil] }],
      skills: [{ label: evil, items: [evil] }],
      achievements: [evil],
      languages: [evil],
    };
    for (const t of RESUME_TEMPLATES) {
      const html = renderResumeHtml(content, t);
      expect(html).not.toContain('<img');
      expect(html).not.toContain('<script>');
      expect(html).toContain('&lt;img src=x onerror=alert(1)&gt;');
    }
  });
});

describe('renderResumeHtml', () => {
  it.each(RESUME_TEMPLATES)('%s is ATS-safe: A4, single column, no tables or images', (template) => {
    const html = renderResumeHtml(ASHA, template);
    expect(html).toMatch(/^<!DOCTYPE html>/);
    expect(html).toContain('size: A4');
    expect(html).not.toMatch(/<table|<img|<svg|<canvas|<iframe|column-count|grid-template/i);
    expect(html).not.toMatch(/@import|url\(|<link /i); // no web fonts or remote assets
    for (const h of ['Summary', 'Experience', 'Projects', 'Education', 'Skills', 'Certifications', 'Achievements', 'Languages']) {
      expect(html).toContain(`<h2>${h}</h2>`);
    }
    expect(html).toContain('<h1>Asha Verma</h1>');
    expect(html).toContain('Acme &lt;Labs&gt;');
    expect(html).toContain('May 2025 – Present');
    expect(html).toContain('<li>Built 12 dashboards in Power BI</li>');
    expect(html).toContain('<strong>Tools:</strong> Excel, SQL');
    expect(html).not.toContain('Empty:');
  });

  it.each(RESUME_TEMPLATES)('%s shows year-only dates as plain years', (template) => {
    const content: ResumeContent = {
      ...ASHA,
      experience: [
        { ...ASHA.experience[0], startDate: '2024-01', endDate: '2025' },
        { ...ASHA.experience[0], title: 'Shop assistant', startDate: '2021', endDate: '2023' },
      ],
      education: [{ ...ASHA.education[0], startDate: '2022', endDate: '2025' }],
      certifications: [{ ...ASHA.certifications[0], date: '2024' }],
    };
    const html = renderResumeHtml(content, template);
    expect(html).toContain('<span class="dates">Jan 2024 – 2025</span>');
    expect(html).toContain('<span class="dates">2021 – 2023</span>');
    expect(html).toContain('<span class="dates">2022 – 2025</span>');
    expect(html).toContain('<span class="dates">2024</span>');
    const model = buildDocModel(content);
    const dates = model.sections.flatMap((s) => (s.kind === 'entries' ? s.entries.map((e) => e.dates) : []));
    expect(dates).toEqual(['Jan 2024 – 2025', '2021 – 2023', '', '2022 – 2025', '2024']);
  });

  it('uses different styling per template', () => {
    const [a, b, c] = RESUME_TEMPLATES.map((t) => renderResumeHtml(ASHA, t));
    expect(a).not.toBe(b);
    expect(b).not.toBe(c);
    expect(a).toContain('Georgia');
  });

  it('only links safe URLs', () => {
    const html = renderResumeHtml(ASHA);
    expect(html).toContain('<a href="https://www.linkedin.com/in/asha/">linkedin.com/in/asha</a>');
    expect(html).not.toContain('href="javascript');
    expect(html).toContain('javascript:alert(1)'); // shown as plain text so nothing is lost
  });

  it('renders the empty résumé without crashing or empty sections', () => {
    const html = renderResumeHtml(EMPTY_RESUME);
    expect(html).not.toContain('<h2>');
    expect(html).not.toContain('<h1>');
  });

  it('puts education first for freshers', () => {
    const ids = buildDocModel({ ...ASHA, experience: [] }).sections.map((s) => s.id);
    expect(ids.indexOf('education')).toBeLessThan(ids.indexOf('projects'));
    const withJob = buildDocModel(ASHA).sections.map((s) => s.id);
    expect(withJob.slice(0, 4)).toEqual(['summary', 'experience', 'projects', 'education']);
  });
});

describe('links and file names', () => {
  it('normalizes hrefs', () => {
    expect(safeHref('github.com/asha')).toBe('https://github.com/asha');
    expect(safeHref('http://x.in')).toBe('http://x.in');
    expect(safeHref('data:text/html,hi')).toBeUndefined();
    expect(safeHref('not a url')).toBeUndefined();
    expect(displayUrl('https://www.asha.dev/')).toBe('asha.dev');
  });

  it('names the PDF after the user', () => {
    expect(resumeFileName('Asha Verma')).toBe('Asha_Verma_Resume.pdf');
    expect(resumeFileName('  José  D’Souza ')).toBe('Jose_D_Souza_Resume.pdf');
    expect(resumeFileName('')).toBe('Resume.pdf');
    expect(resumeFileName('आशा')).toBe('Resume.pdf');
  });
});
