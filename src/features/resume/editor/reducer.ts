import {
  LIMITS,
  type ResumeCertification,
  type ResumeContent,
  type ResumeEducation,
  type ResumeExperience,
  type ResumeProject,
  type ResumeSkillGroup,
} from '@contracts/resume.ts';

/**
 * Pure state machine for the résumé editor. Every action respects the
 * contract's LIMITS, so the content can always be saved as-is.
 */

export type ResumeLink = ResumeContent['contact']['links'][number];

export type ItemMap = {
  experience: ResumeExperience;
  projects: ResumeProject;
  education: ResumeEducation;
  certifications: ResumeCertification;
  skills: ResumeSkillGroup;
  links: ResumeLink;
};
export type ItemSection = keyof ItemMap;
export type StringSection = 'achievements' | 'languages';
export type BulletSection = 'experience' | 'projects';
export type ContactField = 'fullName' | 'email' | 'phone' | 'location';

export const SECTION_LIMITS: Record<ItemSection | StringSection, number> = {
  experience: LIMITS.experience,
  projects: LIMITS.projects,
  education: LIMITS.education,
  certifications: LIMITS.certifications,
  skills: LIMITS.skillGroups,
  links: LIMITS.links,
  achievements: LIMITS.achievements,
  languages: LIMITS.languages,
};

const STRING_MAX: Record<StringSection, number> = { achievements: LIMITS.bullet, languages: 40 };

export type EditorAction =
  | { type: 'replace'; content: ResumeContent }
  | { type: 'setContact'; field: ContactField; value: string }
  | { type: 'setText'; field: 'headline' | 'summary'; value: string }
  | { type: 'addItem'; section: ItemSection }
  | {
      [S in ItemSection]: { type: 'updateItem'; section: S; index: number; patch: Partial<ItemMap[S]> };
    }[ItemSection]
  | { type: 'removeItem'; section: ItemSection; index: number }
  | { type: 'moveItem'; section: ItemSection; from: number; to: number }
  | { type: 'addString'; section: StringSection; value?: string }
  | { type: 'setString'; section: StringSection; index: number; value: string }
  | { type: 'removeString'; section: StringSection; index: number }
  | { type: 'moveString'; section: StringSection; from: number; to: number }
  | { type: 'addBullet'; section: BulletSection; index: number; value?: string }
  | { type: 'setBullet'; section: BulletSection; index: number; bullet: number; value: string }
  | { type: 'removeBullet'; section: BulletSection; index: number; bullet: number }
  | { type: 'moveBullet'; section: BulletSection; index: number; from: number; to: number }
  | { type: 'addSkill'; group: number; value: string }
  | { type: 'removeSkill'; group: number; skill: number }
  | { type: 'addKeywords'; keywords: string[] }
  /** A new skills group holding these skills (ones already on the résumé are skipped). */
  | { type: 'addSkillGroup'; label: string; items: string[] }
  /** Adds a contact link, filling an empty link row first. A link already listed is not added twice. */
  | { type: 'addLink'; label: string; url: string };

export function newItem<S extends ItemSection>(section: S): ItemMap[S] {
  const items: { [K in ItemSection]: ItemMap[K] } = {
    experience: { title: '', company: '', location: '', startDate: '', endDate: '', bullets: [''] },
    projects: { name: '', role: '', link: '', startDate: '', endDate: '', bullets: [''] },
    education: { institution: '', degree: '', field: '', startDate: '', endDate: '', score: '' },
    certifications: { name: '', issuer: '', date: '' },
    skills: { label: '', items: [] },
    links: { label: '', url: '' },
  };
  return items[section];
}

export function itemCount(c: ResumeContent, section: ItemSection | StringSection): number {
  return section === 'links' ? c.contact.links.length : c[section].length;
}

export function canAdd(c: ResumeContent, section: ItemSection | StringSection): boolean {
  return itemCount(c, section) < SECTION_LIMITS[section];
}

export function canAddBullet(c: ResumeContent, section: BulletSection, index: number): boolean {
  const item = c[section][index];
  return !!item && item.bullets.length < LIMITS.bulletsPerItem;
}

/** Max length for each editable string field, used by inputs and by the reducer. */
export const FIELD_MAX: Record<string, number> = {
  fullName: LIMITS.textShort,
  email: LIMITS.textShort,
  phone: 40,
  location: LIMITS.textShort,
  headline: LIMITS.textShort,
  summary: LIMITS.summary,
  link: LIMITS.textMedium,
  url: LIMITS.textMedium,
  score: 40,
  label: 40,
  startDate: 7,
  endDate: 7,
  date: 7,
};

function clip(field: string, value: unknown): unknown {
  if (typeof value !== 'string') return value;
  return value.slice(0, FIELD_MAX[field] ?? LIMITS.textShort);
}

function clipPatch<T extends object>(patch: Partial<T>): Partial<T> {
  const out: Record<string, unknown> = {};
  for (const [k, v] of Object.entries(patch)) {
    if (k === 'bullets' && Array.isArray(v)) {
      out[k] = v.slice(0, LIMITS.bulletsPerItem).map((b) => String(b).slice(0, LIMITS.bullet));
    } else if (k === 'items' && Array.isArray(v)) {
      out[k] = v.slice(0, LIMITS.skillsPerGroup).map((s) => String(s).slice(0, 60));
    } else {
      out[k] = clip(k, v);
    }
  }
  return out as Partial<T>;
}

export function moveInArray<T>(xs: T[], from: number, to: number): T[] {
  if (from === to || from < 0 || from >= xs.length || to < 0 || to >= xs.length) return xs;
  const next = xs.slice();
  const [moved] = next.splice(from, 1);
  next.splice(to, 0, moved);
  return next;
}

function getList<S extends ItemSection>(c: ResumeContent, section: S): ItemMap[S][] {
  return (section === 'links' ? c.contact.links : c[section as Exclude<ItemSection, 'links'>]) as ItemMap[S][];
}

function setList<S extends ItemSection>(c: ResumeContent, section: S, next: ItemMap[S][]): ResumeContent {
  if (section === 'links') return { ...c, contact: { ...c.contact, links: next as ResumeLink[] } };
  return { ...c, [section]: next };
}

function mapBullets(
  c: ResumeContent,
  section: BulletSection,
  index: number,
  fn: (bullets: string[]) => string[],
): ResumeContent {
  const list = c[section];
  const item = list[index];
  if (!item) return c;
  const bullets = fn(item.bullets);
  if (bullets === item.bullets) return c;
  const next = list.slice();
  next[index] = { ...item, bullets } as never;
  return { ...c, [section]: next };
}

function sameSkill(a: string, b: string): boolean {
  return a.trim().toLowerCase() === b.trim().toLowerCase();
}

function hasSkill(c: ResumeContent, value: string): boolean {
  return c.skills.some((g) => g.items.some((s) => sameSkill(s, value)));
}

/** "https://www.github.com/asha/" and "github.com/asha" are the same link. */
function sameUrl(a: string, b: string): boolean {
  const norm = (u: string) => u.trim().toLowerCase().replace(/^https?:\/\//, '').replace(/^www\./, '').replace(/\/+$/, '');
  return norm(a) === norm(b);
}

export function editorReducer(c: ResumeContent, action: EditorAction): ResumeContent {
  switch (action.type) {
    case 'replace':
      return action.content;

    case 'setContact':
      return { ...c, contact: { ...c.contact, [action.field]: clip(action.field, action.value) } };

    case 'setText':
      return { ...c, [action.field]: clip(action.field, action.value) };

    case 'addItem': {
      if (!canAdd(c, action.section)) return c;
      return setList(c, action.section, [...getList(c, action.section), newItem(action.section)]);
    }

    case 'updateItem': {
      const list = getList(c, action.section);
      const item = list[action.index];
      if (!item) return c;
      const next = list.slice();
      next[action.index] = { ...item, ...clipPatch(action.patch as object) };
      return setList(c, action.section, next);
    }

    case 'removeItem': {
      const list = getList(c, action.section);
      if (action.index < 0 || action.index >= list.length) return c;
      return setList(c, action.section, list.filter((_, i) => i !== action.index));
    }

    case 'moveItem': {
      const list = getList(c, action.section);
      const next = moveInArray(list, action.from, action.to);
      return next === list ? c : setList(c, action.section, next);
    }

    case 'addString': {
      if (!canAdd(c, action.section)) return c;
      return { ...c, [action.section]: [...c[action.section], (action.value ?? '').slice(0, STRING_MAX[action.section])] };
    }

    case 'setString': {
      const list = c[action.section];
      if (action.index < 0 || action.index >= list.length) return c;
      const next = list.slice();
      next[action.index] = action.value.slice(0, STRING_MAX[action.section]);
      return { ...c, [action.section]: next };
    }

    case 'removeString': {
      const list = c[action.section];
      if (action.index < 0 || action.index >= list.length) return c;
      return { ...c, [action.section]: list.filter((_, i) => i !== action.index) };
    }

    case 'moveString': {
      const list = c[action.section];
      const next = moveInArray(list, action.from, action.to);
      return next === list ? c : { ...c, [action.section]: next };
    }

    case 'addBullet':
      return mapBullets(c, action.section, action.index, (bs) =>
        bs.length >= LIMITS.bulletsPerItem ? bs : [...bs, (action.value ?? '').slice(0, LIMITS.bullet)],
      );

    case 'setBullet':
      return mapBullets(c, action.section, action.index, (bs) => {
        if (action.bullet < 0 || action.bullet >= bs.length) return bs;
        const next = bs.slice();
        next[action.bullet] = action.value.slice(0, LIMITS.bullet);
        return next;
      });

    case 'removeBullet':
      return mapBullets(c, action.section, action.index, (bs) =>
        action.bullet < 0 || action.bullet >= bs.length ? bs : bs.filter((_, i) => i !== action.bullet),
      );

    case 'moveBullet':
      return mapBullets(c, action.section, action.index, (bs) => moveInArray(bs, action.from, action.to));

    case 'addSkill': {
      const value = action.value.trim().slice(0, 60);
      const group = c.skills[action.group];
      if (!value || !group || group.items.length >= LIMITS.skillsPerGroup || hasSkill(c, value)) return c;
      const skills = c.skills.slice();
      skills[action.group] = { ...group, items: [...group.items, value] };
      return { ...c, skills };
    }

    case 'removeSkill': {
      const group = c.skills[action.group];
      if (!group || action.skill < 0 || action.skill >= group.items.length) return c;
      const skills = c.skills.slice();
      skills[action.group] = { ...group, items: group.items.filter((_, i) => i !== action.skill) };
      return { ...c, skills };
    }

    case 'addKeywords': {
      let next = c;
      for (const raw of action.keywords) {
        const kw = raw.trim().slice(0, 60);
        if (!kw || hasSkill(next, kw)) continue;
        let g = next.skills.findIndex((grp) => grp.items.length < LIMITS.skillsPerGroup);
        if (g === -1) {
          if (next.skills.length >= LIMITS.skillGroups) break;
          next = { ...next, skills: [...next.skills, { label: 'Skills', items: [] }] };
          g = next.skills.length - 1;
        }
        next = editorReducer(next, { type: 'addSkill', group: g, value: kw });
      }
      return next;
    }

    case 'addSkillGroup': {
      if (c.skills.length >= LIMITS.skillGroups) return c;
      const items: string[] = [];
      for (const raw of action.items) {
        const value = raw.trim().slice(0, 60);
        if (!value || hasSkill(c, value) || items.some((s) => sameSkill(s, value)) || items.length >= LIMITS.skillsPerGroup) continue;
        items.push(value);
      }
      if (items.length === 0 && action.items.length > 0) return c;
      return { ...c, skills: [...c.skills, { label: action.label.trim().slice(0, 40), items }] };
    }

    case 'addLink': {
      const url = action.url.trim().slice(0, LIMITS.textMedium);
      const label = action.label.trim().slice(0, 40);
      const links = c.contact.links;
      if (!url || links.some((l) => l.url.trim() && sameUrl(l.url, url))) return c;
      const empty = links.findIndex((l) => !l.url.trim());
      if (empty === -1 && links.length >= LIMITS.links) return c;
      const next = links.slice();
      if (empty === -1) next.push({ label, url });
      else next[empty] = { label, url };
      return { ...c, contact: { ...c.contact, links: next } };
    }
  }
}
