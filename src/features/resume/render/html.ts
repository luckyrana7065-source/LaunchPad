import type { ResumeContent, ResumeTemplate } from '@contracts/resume.ts';
import { buildDocModel, type DocEntry, type DocModel, type DocSection } from './model';

/**
 * ATS-safe HTML for the PDF export. Single column, standard headings, real
 * selectable text, system fonts, A4. No tables, images, icons or columns. Every
 * piece of user text goes through escapeHtml.
 */

const ESCAPES: Record<string, string> = { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;', '`': '&#96;' };

export function escapeHtml(value: string): string {
  return String(value).replace(/[&<>"'`]/g, (ch) => ESCAPES[ch]);
}

type Theme = {
  font: string;
  base: string; // body font size
  margin: string; // @page margin
  nameSize: string;
  nameAlign: 'left' | 'center';
  accent: string;
  headingCss: string;
  gap: string;
};

const THEMES: Record<ResumeTemplate, Theme> = {
  classic: {
    font: "Georgia, 'Times New Roman', Times, serif",
    base: '10.5pt',
    margin: '18mm 18mm',
    nameSize: '20pt',
    nameAlign: 'center',
    accent: '#111111',
    headingCss: 'font-size:11pt;text-transform:uppercase;letter-spacing:0.08em;border-bottom:1px solid #111;padding-bottom:2pt;',
    gap: '10pt',
  },
  modern: {
    font: "'Helvetica Neue', Helvetica, Arial, 'Segoe UI', Roboto, sans-serif",
    base: '10pt',
    margin: '16mm 17mm',
    nameSize: '22pt',
    nameAlign: 'left',
    accent: '#3730A3',
    headingCss: 'font-size:10.5pt;text-transform:uppercase;letter-spacing:0.12em;color:#3730A3;border-bottom:1.5px solid #C7CAF5;padding-bottom:2pt;',
    gap: '10pt',
  },
  compact: {
    font: "Arial, 'Helvetica Neue', Helvetica, 'Segoe UI', Roboto, sans-serif",
    base: '9.5pt',
    margin: '12mm 14mm',
    nameSize: '16pt',
    nameAlign: 'left',
    accent: '#111111',
    headingCss: 'font-size:10pt;text-transform:uppercase;letter-spacing:0.06em;border-bottom:1px solid #999;padding-bottom:1pt;',
    gap: '6pt',
  },
};

function css(t: Theme): string {
  return `
@page { size: A4; margin: ${t.margin}; }
* { box-sizing: border-box; }
html, body { margin: 0; padding: 0; }
body { font-family: ${t.font}; font-size: ${t.base}; line-height: 1.38; color: #111; background: #fff; -webkit-print-color-adjust: exact; }
header { text-align: ${t.nameAlign}; margin-bottom: ${t.gap}; }
h1 { font-size: ${t.nameSize}; margin: 0; font-weight: 700; color: ${t.accent}; letter-spacing: 0.01em; }
.headline { font-size: 1.1em; margin: 2pt 0 0; }
.contact { margin: 4pt 0 0; font-size: 0.95em; }
.contact a { color: inherit; text-decoration: none; }
section { margin-top: ${t.gap}; }
h2 { margin: 0 0 4pt; font-weight: 700; ${t.headingCss} }
.entry { margin: 0 0 6pt; page-break-inside: avoid; break-inside: avoid; }
.row { display: flex; justify-content: space-between; align-items: baseline; gap: 8pt; }
.title { font-weight: 700; }
.dates { white-space: nowrap; font-size: 0.95em; }
.sub { font-style: italic; }
ul { margin: 2pt 0 0; padding-left: 14pt; }
li { margin: 0 0 1.5pt; }
p { margin: 0; }
.skill { margin: 0 0 2pt; }
`;
}

function entryHtml(e: DocEntry): string {
  const head = [e.title && `<span class="title">${escapeHtml(e.title)}</span>`, e.org && `<span>${escapeHtml(e.org)}</span>`]
    .filter(Boolean)
    .join(e.title && e.org ? ' | ' : '');
  const right = e.dates ? `<span class="dates">${escapeHtml(e.dates)}</span>` : '';
  const sub = [e.location, e.detail].filter(Boolean).map(escapeHtml).join(' | ');
  const bullets = e.bullets.length ? `<ul>${e.bullets.map((b) => `<li>${escapeHtml(b)}</li>`).join('')}</ul>` : '';
  return `<div class="entry"><div class="row"><div>${head}</div>${right}</div>${sub ? `<div class="sub">${sub}</div>` : ''}${bullets}</div>`;
}

function sectionHtml(s: DocSection): string {
  let body = '';
  switch (s.kind) {
    case 'paragraph':
      body = `<p>${escapeHtml(s.text)}</p>`;
      break;
    case 'entries':
      body = s.entries.map(entryHtml).join('');
      break;
    case 'skills':
      body = s.groups
        .map((g) =>
          g.label
            ? `<p class="skill"><strong>${escapeHtml(g.label)}:</strong> ${escapeHtml(g.items.join(', '))}</p>`
            : `<p class="skill">${escapeHtml(g.items.join(', '))}</p>`,
        )
        .join('');
      break;
    case 'list':
      body = `<ul>${s.items.map((i) => `<li>${escapeHtml(i)}</li>`).join('')}</ul>`;
      break;
    case 'inline':
      body = `<p>${escapeHtml(s.items.join(', '))}</p>`;
      break;
  }
  return `<section><h2>${escapeHtml(s.heading)}</h2>${body}</section>`;
}

function headerHtml(m: DocModel): string {
  const contact = m.contact
    .map((c) => (c.href ? `<a href="${escapeHtml(c.href)}">${escapeHtml(c.text)}</a>` : escapeHtml(c.text)))
    .join(' &nbsp;|&nbsp; ');
  return `<header>${m.name ? `<h1>${escapeHtml(m.name)}</h1>` : ''}${m.headline ? `<p class="headline">${escapeHtml(m.headline)}</p>` : ''}${
    contact ? `<p class="contact">${contact}</p>` : ''
  }</header>`;
}

export function renderResumeHtml(content: ResumeContent, template: ResumeTemplate = 'classic'): string {
  const model = buildDocModel(content);
  const theme = THEMES[template] ?? THEMES.classic;
  const title = model.name ? `${model.name} - Résumé` : 'Résumé';
  return `<!DOCTYPE html>
<html lang="en">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>${escapeHtml(title)}</title>
<style>${css(theme)}</style>
</head>
<body>
${headerHtml(model)}
${model.sections.map(sectionHtml).join('\n')}
</body>
</html>`;
}

/** "Asha Verma" → "Asha_Verma_Resume.pdf". Accents are dropped so every OS accepts the name. */
export function resumeFileName(fullName: string): string {
  const base = fullName
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/[^A-Za-z0-9]+/g, '_')
    .replace(/^_+|_+$/g, '')
    .slice(0, 60);
  return base ? `${base}_Resume.pdf` : 'Resume.pdf';
}
