import type { ResumeContent, ResumeTemplate } from '@contracts/resume.ts';
import { useTranslation } from 'react-i18next';
import { Platform, StyleSheet, Text, View, type TextStyle } from 'react-native';
import { buildDocModel, type DocEntry, type DocSection } from './model';

/**
 * Native preview of the exported PDF, drawn from the same DocModel as html.ts so
 * no WebView is needed. Always a white "paper" sheet, in light and dark mode.
 * The résumé content stays English; only the app's own text around it (a11y, empty hint) is translated.
 */

const SERIF = Platform.select({ ios: 'Georgia', android: 'serif', default: "Georgia, 'Times New Roman', serif" });
const SANS = Platform.select({ ios: 'Helvetica Neue', android: 'sans-serif', default: "'Helvetica Neue', Helvetica, Arial, sans-serif" });

type Look = { font?: string; base: number; name: number; nameAlign: TextStyle['textAlign']; accent: string; rule: string; gap: number; pad: number };

const LOOKS: Record<ResumeTemplate, Look> = {
  classic: { font: SERIF, base: 10.5, name: 20, nameAlign: 'center', accent: '#111111', rule: '#111111', gap: 10, pad: 22 },
  modern: { font: SANS, base: 10, name: 22, nameAlign: 'left', accent: '#3730A3', rule: '#C7CAF5', gap: 10, pad: 20 },
  compact: { font: SANS, base: 9.5, name: 16, nameAlign: 'left', accent: '#111111', rule: '#999999', gap: 6, pad: 16 },
};

const INK = '#111111';

function Entry({ e, look }: { e: DocEntry; look: Look }) {
  const t: TextStyle = { fontFamily: look.font, fontSize: look.base, lineHeight: look.base * 1.4, color: INK };
  const sub = [e.location, e.detail].filter(Boolean).join(' | ');
  return (
    <View style={styles.entry}>
      <View style={styles.row}>
        <Text style={[t, styles.flex]}>
          {e.title ? <Text style={styles.bold}>{e.title}</Text> : null}
          {e.title && e.org ? ' | ' : ''}
          {e.org}
        </Text>
        {e.dates ? <Text style={[t, styles.dates]}>{e.dates}</Text> : null}
      </View>
      {sub ? <Text style={[t, styles.italic]}>{sub}</Text> : null}
      {e.bullets.map((b, i) => (
        <View key={i} style={styles.bulletRow}>
          <Text style={t}>{'•'}</Text>
          <Text style={[t, styles.flex]}>{b}</Text>
        </View>
      ))}
    </View>
  );
}

function Section({ s, look }: { s: DocSection; look: Look }) {
  const t: TextStyle = { fontFamily: look.font, fontSize: look.base, lineHeight: look.base * 1.4, color: INK };
  const heading: TextStyle = {
    fontFamily: look.font,
    fontSize: look.base + 0.5,
    fontWeight: '700',
    letterSpacing: 1,
    textTransform: 'uppercase',
    color: look.accent,
    borderBottomWidth: 1,
    borderBottomColor: look.rule,
    paddingBottom: 2,
    marginBottom: 4,
  };
  return (
    <View style={{ marginTop: look.gap }}>
      <Text style={heading} accessibilityRole="header">
        {s.heading}
      </Text>
      {s.kind === 'paragraph' ? <Text style={t}>{s.text}</Text> : null}
      {s.kind === 'entries' ? s.entries.map((e, i) => <Entry key={i} e={e} look={look} />) : null}
      {s.kind === 'skills'
        ? s.groups.map((g, i) => (
            <Text key={i} style={t}>
              {g.label ? <Text style={styles.bold}>{`${g.label}: `}</Text> : null}
              {g.items.join(', ')}
            </Text>
          ))
        : null}
      {s.kind === 'list'
        ? s.items.map((item, i) => (
            <View key={i} style={styles.bulletRow}>
              <Text style={t}>{'•'}</Text>
              <Text style={[t, styles.flex]}>{item}</Text>
            </View>
          ))
        : null}
      {s.kind === 'inline' ? <Text style={t}>{s.items.join(', ')}</Text> : null}
    </View>
  );
}

export function ResumePreview({ content, template }: { content: ResumeContent; template: ResumeTemplate }) {
  const { t: translate } = useTranslation('resume');
  const model = buildDocModel(content);
  const look = LOOKS[template];
  const t: TextStyle = { fontFamily: look.font, fontSize: look.base, lineHeight: look.base * 1.4, color: INK, textAlign: look.nameAlign };
  const empty = !model.name && model.sections.length === 0;
  return (
    <View style={[styles.paper, { padding: look.pad }]} accessibilityLabel={translate('preview.paperA11y', { template: translate(`templates.${template}.label`) })}>
      {model.name ? <Text style={{ fontFamily: look.font, fontSize: look.name, fontWeight: '700', color: look.accent, textAlign: look.nameAlign }}>{model.name}</Text> : null}
      {model.headline ? <Text style={[t, { fontSize: look.base * 1.1 }]}>{model.headline}</Text> : null}
      {model.contact.length ? <Text style={[t, styles.contact]}>{model.contact.map((c) => c.text).join('  |  ')}</Text> : null}
      {model.sections.map((s) => (
        <Section key={s.id} s={s} look={look} />
      ))}
      {empty ? <Text style={[t, styles.empty]}>{translate('preview.empty')}</Text> : null}
    </View>
  );
}

const styles = StyleSheet.create({
  paper: {
    backgroundColor: '#FFFFFF',
    borderRadius: 6,
    minHeight: 420,
    shadowColor: '#000',
    shadowOpacity: 0.12,
    shadowRadius: 16,
    shadowOffset: { width: 0, height: 6 },
    elevation: 4,
  },
  contact: { marginTop: 3, color: '#333333' },
  entry: { marginBottom: 6 },
  row: { flexDirection: 'row', alignItems: 'flex-start', gap: 8 },
  flex: { flex: 1 },
  bold: { fontWeight: '700' },
  italic: { fontStyle: 'italic' },
  dates: { flexShrink: 0 },
  bulletRow: { flexDirection: 'row', gap: 6, paddingLeft: 6 },
  empty: { color: '#64748B', marginTop: 40, textAlign: 'center' },
});
