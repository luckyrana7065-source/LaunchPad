import { NOTES_MAX } from './types';

/**
 * Keeps what the person types in a job's notes until it is safely on the server.
 *
 * - Typing is written to the phone shortly after it stops, so closing the app or losing the network
 *   loses nothing. It is sent when the field loses focus, on Save, and when the screen closes.
 * - The field shows the draft while there is one, else the server's text: notes that load late can
 *   never be replaced by an empty box.
 * - A draft left from last time is put back and sent. If the notes changed elsewhere meanwhile,
 *   both texts are kept.
 */
export type LocalNotes = { text: string; base: string };
export type NotesState = {
  /** Typed but not yet saved; null when the field shows the server's text. */
  draft: string | null;
  saving: boolean;
};
export type SaveResult = 'saved' | 'unchanged' | 'failed';

type Deps = {
  readLocal: () => Promise<LocalNotes | null>;
  writeLocal: (notes: LocalNotes) => Promise<unknown>;
  clearLocal: () => Promise<unknown>;
  /** Saves to the server and resolves with the text it now holds. */
  saveRemote: (text: string) => Promise<string>;
  delayMs?: number;
};

const DELAY_MS = 400;

/** The notes to show when a draft from this phone meets the server's text. Never drops either side. */
export function mergeNotes(server: string, local: LocalNotes): string {
  if (local.base === server || local.text === server) return local.text;
  // Changed on another device since: keep both, unless one already contains the other.
  if (server.includes(local.text)) return server;
  if (local.text.includes(server)) return local.text;
  return `${server}\n\n${local.text}`.slice(0, NOTES_MAX);
}

export function createNotesKeeper(initial: string, deps: Deps) {
  let server = initial;
  let state: NotesState = { draft: null, saving: false };
  let timer: ReturnType<typeof setTimeout> | undefined;
  let running: { text: string; promise: Promise<SaveResult> } | null = null;
  const listeners = new Set<() => void>();
  const set = (next: Partial<NotesState>) => {
    state = { ...state, ...next };
    listeners.forEach((l) => l());
  };
  const dirty = () => state.draft !== null && state.draft !== server;

  async function send(text: string): Promise<SaveResult> {
    set({ saving: true });
    try {
      server = await deps.saveRemote(text);
      // Typed more while it was saving: that newer text stays a draft.
      if (state.draft === text) {
        clearTimeout(timer);
        set({ draft: null });
        await deps.clearLocal();
      }
      return 'saved';
    } catch {
      return 'failed';
    } finally {
      running = null;
      set({ saving: false });
    }
  }

  function save(): Promise<SaveResult> {
    const text = state.draft;
    if (text === null) return Promise.resolve('unchanged');
    // Tapping Save also blurs the field: one save, not two.
    if (running?.text === text) return running.promise;
    if (text === server) {
      clearTimeout(timer);
      set({ draft: null });
      return deps.clearLocal().then(() => 'unchanged' as const);
    }
    // One at a time, so an older text can't land after a newer one.
    const promise = running ? running.promise.then(() => save()) : send(text);
    if (!running) running = { text, promise };
    return promise;
  }

  return {
    snapshot: () => state,
    subscribe(l: () => void) {
      listeners.add(l);
      return () => {
        listeners.delete(l);
      };
    },
    /** The server's text changed (the job was loaded or refreshed). */
    setServer(text: string) {
      server = text;
    },
    edit(text: string) {
      set({ draft: text.slice(0, NOTES_MAX) });
      clearTimeout(timer);
      timer = setTimeout(() => {
        if (state.draft !== null) void deps.writeLocal({ text: state.draft, base: server });
      }, deps.delayMs ?? DELAY_MS);
    },
    save,
    /** Puts back what was typed last time and never reached the server, then sends it. */
    async restore(): Promise<void> {
      const local = await deps.readLocal();
      // Typing already: that is the newest text.
      if (!local || state.draft !== null) return;
      const text = mergeNotes(server, local);
      if (text === server) {
        await deps.clearLocal();
        return;
      }
      set({ draft: text });
      await save();
    },
    /** The screen is closing: keep it on the phone at once, and try to send it. */
    async flush(): Promise<void> {
      clearTimeout(timer);
      if (!dirty()) return;
      await deps.writeLocal({ text: state.draft as string, base: server });
      await save();
    },
  };
}

export type NotesKeeper = ReturnType<typeof createNotesKeeper>;
