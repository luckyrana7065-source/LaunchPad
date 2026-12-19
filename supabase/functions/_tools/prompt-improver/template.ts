// A system prompt lives in the source as a template literal, e.g.
//   export const STRUCTURE_SYSTEM = `... ${DATA_NOT_INSTRUCTIONS} ... 0-${MAX_WARNINGS} warnings ...`;
// The improver edits the template text (placeholders included), because that is what goes into
// the pull request. To test a draft it renders it with the placeholders' current values, which it
// reads off the live constant the module exports.

/** Every `${...}` placeholder in a template, in order (repeats included). */
export function placeholdersIn(template: string): string[] {
  return template.match(/\$\{[^}]*\}/g) ?? [];
}

/**
 * The text between the backticks of `export const <name> = \`...\``, exactly as written in the file.
 * Throws if the constant is missing or is not a plain template literal.
 */
export function extractTemplate(fileText: string, constName: string): string {
  const head = new RegExp(`export const ${constName}\\s*=\\s*\``);
  const m = head.exec(fileText);
  if (!m) throw new Error(`${constName} is not declared as a template literal`);
  const start = m.index + m[0].length;
  let depth = 0;
  for (let i = start; i < fileText.length; i++) {
    const ch = fileText[i];
    if (ch === '\\') throw new Error(`${constName} contains a backslash; the improver only edits plain text prompts`);
    if (depth === 0 && ch === '$' && fileText[i + 1] === '{') {
      depth = 1;
      i++;
    } else if (depth > 0 && ch === '{') depth++;
    else if (depth > 0 && ch === '}') depth--;
    else if (depth === 0 && ch === '`') return fileText.slice(start, i);
  }
  throw new Error(`${constName} has no closing backtick`);
}

const escapeRegExp = (s: string) => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');

/**
 * The value of each placeholder, read by lining the template up against the rendered prompt.
 * Throws if they don't line up (the source and the imported constant disagree).
 */
export function placeholderValues(template: string, rendered: string): Map<string, string> {
  const parts = template.split(/(\$\{[^}]*\})/);
  const groupOf = new Map<string, number>();
  let pattern = '^';
  for (let i = 0; i < parts.length; i++) {
    if (i % 2 === 0) {
      pattern += escapeRegExp(parts[i]);
    } else if (groupOf.has(parts[i])) {
      pattern += `\\${groupOf.get(parts[i])}`;
    } else {
      groupOf.set(parts[i], groupOf.size + 1);
      pattern += '([\\s\\S]*?)';
    }
  }
  const m = new RegExp(`${pattern}$`).exec(rendered);
  if (!m) throw new Error('The prompt in the source file does not match the prompt the module exports');
  return new Map([...groupOf].map(([expr, group]) => [expr, m[group]]));
}

/** Fills in the placeholders. Throws on a placeholder with no known value. */
export function renderTemplate(template: string, values: Map<string, string>): string {
  return template.replace(/\$\{[^}]*\}/g, (expr) => {
    const v = values.get(expr);
    if (v === undefined) throw new Error(`Unknown placeholder ${expr}`);
    return v;
  });
}
