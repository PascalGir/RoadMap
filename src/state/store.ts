import { applyPatches, enablePatches, produceWithPatches, type Patch } from 'immer';
import { create } from 'zustand';
import type { ID, Project, ViewKind } from '../domain/model';
import { checkIntegrity } from '../domain/schema';
import { CommandError, type Command } from './commands';

enablePatches();

export const HISTORY_LIMIT = 200;

interface HistoryEntry { label: string; patches: Patch[]; inverse: Patch[] }

export interface ProjectState {
  project: Project | null;
  selection: ID[];
  canUndo: boolean;
  canRedo: boolean;
  /** Incrémenté à chaque changement de données (y compris undo/redo). */
  revision: number;
  undoLabel: string | null;
  redoLabel: string | null;
  load(p: Project): void;
  close(): void;
  dispatch(c: Command): void;
  undo(): void;
  redo(): void;
  select(ids: ID[]): void;
  /** Remplace le projet sans toucher à l'historique (ex. updatedAt après sauvegarde). */
  replaceSilently(p: Project): void;
  /** Vue active : enregistrée avec le projet, mais hors Annuler/Rétablir. */
  setActiveView(view: ViewKind): void;
}

let past: HistoryEntry[] = [];
let future: HistoryEntry[] = [];

export const useProjectStore = create<ProjectState>((set, get) => {
  const flags = () => ({
    canUndo: past.length > 0,
    canRedo: future.length > 0,
    undoLabel: past.at(-1)?.label ?? null,
    redoLabel: future.at(-1)?.label ?? null,
  });

  const pruneSelection = (p: Project, sel: ID[]) => {
    const ids = new Set([...p.items.map(i => i.id), ...p.groups.map(g => g.id)]);
    return sel.filter(id => ids.has(id));
  };

  return {
    project: null,
    selection: [],
    canUndo: false,
    canRedo: false,
    revision: 0,
    undoLabel: null,
    redoLabel: null,

    load(p) {
      past = [];
      future = [];
      set({ project: p, selection: [], revision: 0, ...flags() });
    },

    close() {
      past = [];
      future = [];
      set({ project: null, selection: [], revision: 0, ...flags() });
    },

    dispatch(c) {
      const current = get().project;
      if (!current) throw new CommandError('Aucun projet ouvert');
      const before = new Set(checkIntegrity(current));
      let next: Project, patches: Patch[], inverse: Patch[];
      try {
        [next, patches, inverse] = produceWithPatches(current, draft => {
          c.apply(draft);
          draft.updatedAt = new Date().toISOString();
        });
      } catch (e) {
        if (e instanceof CommandError) throw e;
        throw new CommandError(e instanceof Error ? e.message : String(e));
      }
      const fresh = checkIntegrity(next).filter(x => !before.has(x));
      if (fresh.length) throw new CommandError(fresh[0]);
      past.push({ label: c.label, patches, inverse });
      if (past.length > HISTORY_LIMIT) past.shift();
      future = [];
      set(s => ({ project: next, revision: s.revision + 1, selection: pruneSelection(next, s.selection), ...flags() }));
    },

    undo() {
      const p = get().project;
      const e = past.pop();
      if (!p || !e) return;
      const next = applyPatches(p, e.inverse);
      future.push(e);
      set(s => ({ project: next, revision: s.revision + 1, selection: pruneSelection(next, s.selection), ...flags() }));
    },

    redo() {
      const p = get().project;
      const e = future.pop();
      if (!p || !e) return;
      const next = applyPatches(p, e.patches);
      past.push(e);
      set(s => ({ project: next, revision: s.revision + 1, selection: pruneSelection(next, s.selection), ...flags() }));
    },

    select(ids) {
      set({ selection: ids });
    },

    replaceSilently(p) {
      set({ project: p });
    },

    setActiveView(view) {
      const p = get().project;
      if (!p || p.roadmaps[0]?.activeView === view) return;
      const next: Project = { ...p, roadmaps: p.roadmaps.map((r, i) => (i === 0 ? { ...r, activeView: view } : r)), updatedAt: new Date().toISOString() };
      set(s => ({ project: next, revision: s.revision + 1 }));
    },
  };
});
