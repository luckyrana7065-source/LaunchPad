import { createSseParser, type SseEvent } from './sse';

function parse(chunks: string[], end = true): SseEvent[] {
  const out: SseEvent[] = [];
  const p = createSseParser((e) => out.push(e));
  for (const c of chunks) p.push(c);
  if (end) p.end();
  return out;
}

/** Every way of cutting `text` into two pieces, plus one character at a time. */
function splits(text: string): string[][] {
  const out: string[][] = [[text], text.split('')];
  for (let i = 1; i < text.length; i++) out.push([text.slice(0, i), text.slice(i)]);
  return out;
}

const STREAM =
  'event: meta\ndata: {"callId":"c1","promptVersion":"abcd1234"}\n\n' +
  'event: delta\ndata: {"text":"Data analyst"}\n\n' +
  'event: delta\ndata: {"text":" with SQL."}\n\n' +
  'event: done\ndata: {"summary":"Data analyst with SQL."}\n\n';

const EXPECTED: SseEvent[] = [
  { event: 'meta', data: '{"callId":"c1","promptVersion":"abcd1234"}' },
  { event: 'delta', data: '{"text":"Data analyst"}' },
  { event: 'delta', data: '{"text":" with SQL."}' },
  { event: 'done', data: '{"summary":"Data analyst with SQL."}' },
];

describe('createSseParser', () => {
  it('reads the events the summary stream sends, in order', () => {
    expect(parse([STREAM])).toEqual(EXPECTED);
  });

  it('gives the same events however the text is split into chunks', () => {
    for (const chunks of splits(STREAM)) expect(parse(chunks)).toEqual(EXPECTED);
  });

  it('handles CRLF and lone CR line endings, even when a CRLF is split across chunks', () => {
    const crlf = STREAM.replace(/\n/g, '\r\n');
    const cr = STREAM.replace(/\n/g, '\r');
    for (const text of [crlf, cr]) {
      for (const chunks of splits(text)) expect(parse(chunks)).toEqual(EXPECTED);
    }
    // A CR at the end of one chunk and LF at the start of the next is one line break, not two.
    expect(parse(['event: delta\r', '\ndata: a\r', '\n\r', '\n'])).toEqual([{ event: 'delta', data: 'a' }]);
  });

  it('joins multi-line data with newlines', () => {
    expect(parse(['data: line one\ndata: line two\ndata:\ndata: line four\n\n'])).toEqual([
      { event: 'message', data: 'line one\nline two\n\nline four' },
    ]);
  });

  it('drops only one space after the colon, and accepts no space', () => {
    expect(parse(['data:a\n\n', 'data:  two spaces\n\n', 'data\n\n'])).toEqual([
      { event: 'message', data: 'a' },
      { event: 'message', data: ' two spaces' },
      { event: 'message', data: '' },
    ]);
  });

  it('ignores comments, retry and unknown fields, and does not dispatch events without data', () => {
    expect(parse([': keep-alive\n\nretry: 3000\nfoo: bar\n\nevent: ping\n\nevent: delta\n: note\ndata: x\n\n'])).toEqual([{ event: 'delta', data: 'x' }]);
  });

  it('resets the event type after each event', () => {
    expect(parse(['event: delta\ndata: a\n\ndata: b\n\n'])).toEqual([
      { event: 'delta', data: 'a' },
      { event: 'message', data: 'b' },
    ]);
  });

  it('keeps the last event id', () => {
    expect(parse(['id: 7\ndata: a\n\ndata: b\n\n'])).toEqual([
      { event: 'message', data: 'a', id: '7' },
      { event: 'message', data: 'b', id: '7' },
    ]);
  });

  it('skips a byte-order mark at the start only', () => {
    expect(parse(['\uFEFFdata: a\n\n'])).toEqual([{ event: 'message', data: 'a' }]);
    // Later, it is just part of the line: "\uFEFFdata" is an unknown field.
    expect(parse(['data: a\n\n', '\uFEFFdata: b\n\n'])).toEqual([{ event: 'message', data: 'a' }]);
  });

  it('keeps text with colons, braces and unicode intact', () => {
    const data = '{"text":"B.Com · GST: ₹2 lakh – “quoted”"}';
    expect(parse([`event: delta\ndata: ${data}\n\n`])).toEqual([{ event: 'delta', data }]);
  });

  it('drops an event that never got its blank line, and dispatches nothing until it does', () => {
    const out: SseEvent[] = [];
    const p = createSseParser((e) => out.push(e));
    p.push('event: delta\ndata: half');
    expect(out).toEqual([]);
    p.push('\n');
    expect(out).toEqual([]);
    p.push('\n');
    expect(out).toEqual([{ event: 'delta', data: 'half' }]);
    p.push('event: done\ndata: {"summary":"x"}\n');
    p.end();
    expect(out).toHaveLength(1);
  });

  it('ignores empty chunks', () => {
    expect(parse(['', 'data: a', '', '\n', '', '\n'])).toEqual([{ event: 'message', data: 'a' }]);
  });
});
