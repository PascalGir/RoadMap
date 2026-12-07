import { openDB, type DBSchema, type IDBPDatabase } from 'idb';
import { defaultViewSettings, type ID, type ISODate, type Project, type ViewKind, type ViewSettings } from '../domain/model';
import { parseViewSettings } from '../domain/schema';

export const MAX_SNAPSHOTS = 10;

export interface ProjectSummary {
  id: ID; name: string; archived: boolean; updatedAt: string;
  startDate?: ISODate; endDate?: ISODate; itemCount: number;
}

export class ConflictError extends Error {
  constructor(message = 'Ce projet a été modifié dans un autre onglet') {
    super(message);
    this.name = 'ConflictError';
  }
}

export class StorageError extends Error {
  constructor(message: string) {
    super(message);
    this.name = 'StorageError';
  }
}

interface SnapshotRow { id?: number; projectId: ID; takenAt: string; project: Project }

interface RsDB extends DBSchema {
  projects: { key: ID; value: Project };
  settings: { key: string; value: ViewSettings };
  snapshots: { key: number; value: SnapshotRow; indexes: { projectId: ID } };
}

let dbPromise: Promise<IDBPDatabase<RsDB>> | null = null;

function db(): Promise<IDBPDatabase<RsDB>> {
  if (!dbPromise) {
    dbPromise = openDB<RsDB>('roadmap-studio', 1, {
      upgrade(d) {
        d.createObjectStore('projects', { keyPath: 'id' });
        d.createObjectStore('settings');
        const s = d.createObjectStore('snapshots', { keyPath: 'id', autoIncrement: true });
        s.createIndex('projectId', 'projectId');
      },
    }).catch(e => {
      dbPromise = null;
      throw new StorageError(`Base locale inaccessible : ${e instanceof Error ? e.message : String(e)}`);
    });
  }
  return dbPromise;
}

async function guard<T>(op: () => Promise<T>): Promise<T> {
  try {
    return await op();
  } catch (e) {
    if (e instanceof ConflictError || e instanceof StorageError) throw e;
    throw new StorageError(e instanceof Error ? e.message : String(e));
  }
}

const settingsKey = (projectId: ID, roadmapId: ID, view: ViewKind) => `${projectId}|${roadmapId}|${view}`;

function summary(p: Project): ProjectSummary {
  const s: ProjectSummary = { id: p.id, name: p.name, archived: p.archived, updatedAt: p.updatedAt, itemCount: p.items.length };
  if (p.startDate) s.startDate = p.startDate;
  if (p.endDate) s.endDate = p.endDate;
  return s;
}

export const repo = {
  listProjects: () =>
    guard(async () => {
      const all = await (await db()).getAll('projects');
      return all.map(summary).sort((a, b) => (a.updatedAt < b.updatedAt ? 1 : -1));
    }),

  getProject: (id: ID) => guard(async () => (await (await db()).get('projects', id)) ?? null),

  /** expectedUpdatedAt : null pour un nouveau projet ; sinon l'updatedAt connu au dernier enregistrement. */
  saveProject: (p: Project, expectedUpdatedAt: string | null) =>
    guard(async () => {
      const tx = (await db()).transaction('projects', 'readwrite');
      const existing = await tx.store.get(p.id);
      if (existing && expectedUpdatedAt !== null && existing.updatedAt !== expectedUpdatedAt) {
        tx.done.catch(() => undefined);
        tx.abort();
        throw new ConflictError();
      }
      await tx.store.put(p);
      await tx.done;
    }),

  deleteProject: (id: ID) =>
    guard(async () => {
      const d = await db();
      const tx = d.transaction(['projects', 'snapshots', 'settings'], 'readwrite');
      await tx.objectStore('projects').delete(id);
      const snaps = tx.objectStore('snapshots');
      for (const key of await snaps.index('projectId').getAllKeys(id)) await snaps.delete(key);
      const settings = tx.objectStore('settings');
      for (const key of await settings.getAllKeys()) if (String(key).startsWith(`${id}|`)) await settings.delete(key);
      await tx.done;
    }),

  saveSnapshot: (p: Project) =>
    guard(async () => {
      const d = await db();
      const tx = d.transaction('snapshots', 'readwrite');
      await tx.store.add({ projectId: p.id, takenAt: new Date().toISOString(), project: p });
      const keys = await tx.store.index('projectId').getAllKeys(p.id);
      keys.sort((a, b) => a - b);
      for (const k of keys.slice(0, Math.max(0, keys.length - MAX_SNAPSHOTS))) await tx.store.delete(k);
      await tx.done;
    }),

  listSnapshots: (projectId: ID) =>
    guard(async () => {
      const rows = await (await db()).getAllFromIndex('snapshots', 'projectId', projectId);
      return rows
        .map(r => ({ id: r.id!, takenAt: r.takenAt, name: r.project.name }))
        .sort((a, b) => b.id - a.id);
    }),

  getSnapshot: (id: number) => guard(async () => (await (await db()).get('snapshots', id))?.project ?? null),

  getViewSettings: (projectId: ID, roadmapId: ID, view: ViewKind) =>
    guard(async () => {
      const stored = await (await db()).get('settings', settingsKey(projectId, roadmapId, view));
      return parseViewSettings({ ...defaultViewSettings(), ...(stored ?? {}) }) ?? defaultViewSettings();
    }),

  setViewSettings: (projectId: ID, roadmapId: ID, view: ViewKind, s: ViewSettings) =>
    guard(async () => { await (await db()).put('settings', s, settingsKey(projectId, roadmapId, view)); }),

  getAllViewSettings: (projectId: ID) =>
    guard(async () => {
      const d = await db();
      const out: Record<string, ViewSettings> = {};
      for (const key of await d.getAllKeys('settings')) {
        const k = String(key);
        if (k.startsWith(`${projectId}|`)) out[k.slice(projectId.length + 1)] = (await d.get('settings', k))!;
      }
      return out;
    }),

  putAllViewSettings: (projectId: ID, settings: Record<string, ViewSettings>) =>
    guard(async () => {
      const d = await db();
      for (const [k, v] of Object.entries(settings)) if (parseViewSettings(v)) await d.put('settings', v, `${projectId}|${k}`);
    }),

  requestPersistence: async (): Promise<boolean> => {
    try {
      return (await navigator.storage?.persist?.()) ?? false;
    } catch {
      return false;
    }
  },
};
