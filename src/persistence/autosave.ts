import { ConflictError } from './db';

export type SaveState = 'saved' | 'dirty' | 'saving' | 'error' | 'conflict';

export interface Autosaver<T = void> {
  /** Mémorise la valeur à enregistrer (la plus récente l'emporte). */
  schedule(value?: T): void;
  flush(): Promise<void>;
  state(): SaveState;
  lastError(): string | null;
  subscribe(fn: (s: SaveState) => void): () => void;
  dispose(): void;
}

/**
 * Enregistre delayMs après la dernière modification (spec §5.6 : 800 ms).
 * La valeur est capturée au moment de schedule() : un enregistrement en cours ou la fermeture
 * de l'éditeur ne peuvent pas faire perdre la dernière version.
 */
export function createAutosaver<T = void>(save: (value: T) => Promise<void>, delayMs = 800): Autosaver<T> {
  let latest: T;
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
    const value = latest;
    setState('saving');
    running = (async () => {
      try {
        await save(value);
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
    schedule(value?: T) {
      latest = value as T;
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
