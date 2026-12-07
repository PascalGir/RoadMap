import { ConflictError } from './db';

export type SaveState = 'saved' | 'dirty' | 'saving' | 'error' | 'conflict';

export interface Autosaver {
  schedule(): void;
  flush(): Promise<void>;
  state(): SaveState;
  lastError(): string | null;
  subscribe(fn: (s: SaveState) => void): () => void;
  dispose(): void;
}

/** Enregistre delayMs après la dernière modification (spec §5.6 : 800 ms). */
export function createAutosaver(save: () => Promise<void>, delayMs = 800): Autosaver {
  let state: SaveState = 'saved';
  let error: string | null = null;
  let timer: ReturnType<typeof setTimeout> | null = null;
  let pending = false;
  let running: Promise<void> | null = null;
  const subs = new Set<(s: SaveState) => void>();

  const setState = (s: SaveState) => {
    state = s;
    subs.forEach(fn => fn(s));
  };

  const run = async (): Promise<void> => {
    if (running) {
      await running;
      if (!pending) return;
    }
    if (!pending || state === 'conflict') return;
    pending = false;
    setState('saving');
    running = (async () => {
      try {
        await save();
        error = null;
        setState(pending ? 'dirty' : 'saved');
      } catch (e) {
        error = e instanceof Error ? e.message : String(e);
        pending = true;
        setState(e instanceof ConflictError ? 'conflict' : 'error');
      }
    })();
    await running;
    running = null;
  };

  return {
    schedule() {
      pending = true;
      if (state !== 'conflict') setState('dirty');
      if (timer) clearTimeout(timer);
      timer = setTimeout(() => { timer = null; void run(); }, delayMs);
    },
    async flush() {
      if (timer) { clearTimeout(timer); timer = null; }
      await run();
    },
    state: () => state,
    lastError: () => error,
    subscribe(fn) { subs.add(fn); return () => subs.delete(fn); },
    dispose() { if (timer) clearTimeout(timer); subs.clear(); },
  };
}
