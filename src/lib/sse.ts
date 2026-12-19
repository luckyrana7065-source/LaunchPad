/**
 * A small Server-Sent Events parser (the WHATWG "event stream" format), fed text as it arrives.
 * Pure: no network, no timers. Text can be split anywhere, even between a CR and its LF.
 *
 * - Lines end in LF, CRLF or a lone CR. A blank line dispatches the event.
 * - `data:` lines are joined with "\n"; an event with no data is not dispatched.
 * - `event:` sets the type (default "message"); `id:` is kept; `retry:` and unknown fields are ignored.
 * - Lines starting with ":" are comments (keep-alives). One space after the colon is dropped.
 * - A byte-order mark at the very start is skipped. An event left without its blank line
 *   when the stream ends is dropped, as browsers do.
 */

export type SseEvent = { event: string; data: string; id?: string };

export type SseParser = {
  /** Feed the next piece of decoded text. Calls onEvent for every event it completes. */
  push: (text: string) => void;
  /** The stream ended. Anything buffered without a blank line after it is discarded. */
  end: () => void;
};

export function createSseParser(onEvent: (e: SseEvent) => void): SseParser {
  let buffer = '';
  let started = false;
  /** The last piece ended in CR: a LF at the start of the next piece belongs to it. */
  let pendingCr = false;
  let type = '';
  let data: string[] = [];
  let lastId: string | undefined;

  const dispatch = () => {
    if (data.length) onEvent({ event: type || 'message', data: data.join('\n'), ...(lastId !== undefined ? { id: lastId } : {}) });
    type = '';
    data = [];
  };

  const line = (l: string) => {
    if (l === '') return dispatch();
    if (l.startsWith(':')) return;
    const colon = l.indexOf(':');
    const field = colon === -1 ? l : l.slice(0, colon);
    let value = colon === -1 ? '' : l.slice(colon + 1);
    if (value.startsWith(' ')) value = value.slice(1);
    if (field === 'event') type = value;
    else if (field === 'data') data.push(value);
    else if (field === 'id' && !value.includes('\0')) lastId = value;
  };

  return {
    push(text) {
      if (!text) return;
      if (!started) {
        started = true;
        if (text.charCodeAt(0) === 0xfeff) text = text.slice(1);
      }
      if (pendingCr && text[0] === '\n') text = text.slice(1);
      pendingCr = false;
      buffer += text;
      let start = 0;
      for (let i = 0; i < buffer.length; i++) {
        const c = buffer[i];
        if (c !== '\n' && c !== '\r') continue;
        line(buffer.slice(start, i));
        if (c === '\r') {
          if (i + 1 < buffer.length) {
            if (buffer[i + 1] === '\n') i++;
          } else {
            pendingCr = true;
          }
        }
        start = i + 1;
      }
      buffer = buffer.slice(start);
    },
    end() {
      buffer = '';
      type = '';
      data = [];
    },
  };
}
