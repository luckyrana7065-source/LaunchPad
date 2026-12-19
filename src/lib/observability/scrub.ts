/**
 * Removes personal details from anything sent to the crash reporter. Pure, so it is easy to test.
 * Crash reports may only say *what* broke and *where*, never who it happened to or what they typed.
 */

const EMAIL = /[A-Z0-9._%+-]+@[A-Z0-9.-]+\.[A-Z]{2,}/gi;
// Phone numbers: an optional +country code, then 10 or more digits with optional spaces or dashes.
const PHONE = /(?:\+\d{1,3}[\s-]?)?(?:\d[\s-]?){9,}\d/g;
// Bearer tokens and JWT-looking strings.
const TOKEN = /\b(?:Bearer\s+)?eyJ[\w-]+\.[\w-]+\.[\w-]+\b/g;

export function scrubText(text: string): string {
  return text.replace(TOKEN, '[token]').replace(EMAIL, '[email]').replace(PHONE, '[number]');
}

/** Keeps the host and path of a URL, drops the query string and fragment (they can carry ids or tokens). */
export function scrubUrl(url: string): string {
  const cut = url.search(/[?#]/);
  return scrubText(cut === -1 ? url : url.slice(0, cut));
}

type Exception = { type?: string; value?: string };
type Breadcrumb = { category?: string; message?: string; data?: { [key: string]: any } };

/** The parts of a crash report this module touches. Everything not listed here is passed through. */
export type ScrubbableEvent = {
  user?: unknown;
  request?: { url?: string };
  message?: string;
  exception?: { values?: Exception[] };
  breadcrumbs?: Breadcrumb[];
  extra?: unknown;
  contexts?: Record<string, unknown>;
  server_name?: string;
};

export function scrubBreadcrumb<B extends Breadcrumb>(crumb: B): B | null {
  // Console output can contain anything, including résumé text: never send it.
  if (crumb.category === 'console') return null;
  const out: B = { ...crumb };
  if (out.message) out.message = scrubText(out.message);
  if (out.data) {
    const data: Record<string, unknown> = {};
    // Network breadcrumbs: keep method, status and a trimmed URL; drop bodies and headers.
    for (const k of ['method', 'status_code', 'reason']) if (k in out.data) data[k] = out.data[k];
    if (typeof out.data.url === 'string') data.url = scrubUrl(out.data.url);
    // Navigation breadcrumbs: keep route names, which are patterns like "/resume/[id]".
    for (const k of ['from', 'to']) if (typeof out.data[k] === 'string') data[k] = scrubUrl(out.data[k] as string);
    out.data = data;
  }
  return out;
}

export function scrubEvent<E extends ScrubbableEvent>(event: E): E {
  const out: E = { ...event };
  delete out.user;
  delete out.extra;
  delete out.server_name;
  if (out.request) out.request = (out.request.url ? { url: scrubUrl(out.request.url) } : {}) as E['request'];
  if (out.message) out.message = scrubText(out.message);
  if (out.exception?.values) {
    out.exception = {
      ...out.exception,
      values: out.exception.values.map((v) => ({ ...v, value: v.value ? scrubText(v.value) : v.value })),
    } as E['exception'];
  }
  if (out.breadcrumbs) out.breadcrumbs = out.breadcrumbs.map(scrubBreadcrumb).filter((b) => b !== null) as E['breadcrumbs'];
  if (out.contexts) {
    // Device and OS contexts are fine; app state contexts set by libraries may hold anything.
    const { device, os, app, runtime, react_native_context } = out.contexts;
    // A phone's name is often the owner's name ("Asha's iPhone").
    const safeDevice = device && typeof device === 'object' ? { ...(device as Record<string, unknown>), name: undefined } : device;
    out.contexts = Object.fromEntries(
      Object.entries({ device: safeDevice, os, app, runtime, react_native_context }).filter(([, v]) => v !== undefined),
    ) as E['contexts'];
  }
  return out;
}
