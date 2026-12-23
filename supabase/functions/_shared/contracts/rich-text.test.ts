// Jest test (server project). The reference lets `deno check` type the globals too.
/// <reference types="npm:@types/jest@30" />
import { parseBlocks, parseInline, plainText } from './rich-text.ts';

describe('rich text', () => {
  it('reads bold, highlight and code, and leaves look-alikes alone', () => {
    expect(parseInline('Use **SUMIF** to add ==only the rows you need==, e.g. `=SUMIF(A2:A9,"Pune",B2:B9)`.')).toEqual([
      { text: 'Use ' },
      { text: 'SUMIF', style: 'bold' },
      { text: ' to add ' },
      { text: 'only the rows you need', style: 'mark' },
      { text: ', e.g. ' },
      { text: '=SUMIF(A2:A9,"Pune",B2:B9)', style: 'code' },
      { text: '.' },
    ]);
    // Comparisons, a lone asterisk and code containing markers are not formatting.
    expect(parseInline('if x == 5 then 2 * 3')).toEqual([{ text: 'if x == 5 then 2 * 3' }]);
    expect(parseInline('`a ** b`')).toEqual([{ text: 'a ** b', style: 'code' }]);
    // A clipped string loses its stray marker instead of showing it.
    expect(parseInline('Keep **this')).toEqual([{ text: 'Keep this' }]);
  });

  it('splits paragraphs, bullets, numbered steps and code blocks', () => {
    const text = 'Intro line\nsecond line\n\n- one\n- **two**\n\n1. Open Excel\n2. Type it\n\n```\nSELECT *\nFROM orders\n```\nAfter.';
    expect(parseBlocks(text)).toEqual([
      { kind: 'paragraph', lines: [[{ text: 'Intro line' }], [{ text: 'second line' }]] },
      { kind: 'bullets', items: [[{ text: 'one' }], [{ text: 'two', style: 'bold' }]] },
      { kind: 'steps', start: 1, items: [[{ text: 'Open Excel' }], [{ text: 'Type it' }]] },
      { kind: 'code', text: 'SELECT *\nFROM orders' },
      { kind: 'paragraph', lines: [[{ text: 'After.' }]] },
    ]);
  });

  it('a quiz question can carry a few lines of code', () => {
    expect(parseBlocks('What does this show?\n```\nprint(60 * 4)\n```')).toEqual([
      { kind: 'paragraph', lines: [[{ text: 'What does this show?' }]] },
      { kind: 'code', text: 'print(60 * 4)' },
    ]);
  });

  it('plain text drops the markers for screen readers', () => {
    expect(plainText('You got **3 of 4** right\n- `=SUM(A1:A5)` adds\n```\ncode\n```')).toBe('You got 3 of 4 right\n=SUM(A1:A5) adds\ncode');
  });

  it('old lessons with no markers come out unchanged', () => {
    expect(parseBlocks('A plain paragraph.')).toEqual([{ kind: 'paragraph', lines: [[{ text: 'A plain paragraph.' }]] }]);
  });
});
