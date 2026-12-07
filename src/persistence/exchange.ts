import { createId, CURRENT_SCHEMA_VERSION, type ID, type Project, type ViewSettings } from '../domain/model';
import { parseProject, parseViewSettings } from '../domain/schema';
import { migrate, MigrationError } from './migrations';

export const EXPORT_FORMAT = 'roadmap-studio';

export function exportProjectJson(p: Project, settings: Record<string, ViewSettings>): string {
  return JSON.stringify(
    { format: EXPORT_FORMAT, schemaVersion: CURRENT_SCHEMA_VERSION, exportedAt: new Date().toISOString(), project: p, settings },
    null,
    2,
  );
}

export type ImportResult =
  | { ok: true; project: Project; settings: Record<string, ViewSettings>; renamedAsCopy: boolean }
  | { ok: false; errors: string[] };

export function importProjectJson(text: string, existingIds: Set<ID>): ImportResult {
  let raw: any;
  try {
    raw = JSON.parse(text);
  } catch {
    return { ok: false, errors: ["Le fichier n'est pas un JSON valide."] };
  }
  if (raw?.format !== EXPORT_FORMAT || typeof raw.project !== 'object') {
    return { ok: false, errors: ["Ce fichier n'est pas un export RoadMap Studio."] };
  }
  let migrated: any;
  try {
    if (typeof raw.schemaVersion === 'number' && raw.schemaVersion > CURRENT_SCHEMA_VERSION) migrate(raw);
    migrated = migrate(raw.project);
  } catch (e) {
    return { ok: false, errors: [e instanceof MigrationError ? e.message : String(e)] };
  }
  const parsed = parseProject(migrated);
  if (!parsed.ok) return parsed;
  let project = parsed.project;
  let renamedAsCopy = false;
  if (existingIds.has(project.id)) {
    project = { ...project, id: createId(), name: `${project.name} (copie)` };
    renamedAsCopy = true;
  }
  // Réglages d'affichage : on ne garde que les entrées valides (une entrée invalide est ignorée).
  const settings: Record<string, ViewSettings> = {};
  if (raw.settings && typeof raw.settings === 'object') {
    for (const [k, v] of Object.entries(raw.settings)) {
      const ok = parseViewSettings(v);
      if (ok) settings[k] = ok;
    }
  }
  return { ok: true, project, settings, renamedAsCopy };
}

/** Déclenche le téléchargement d'un fichier texte dans le navigateur. */
export function downloadText(filename: string, text: string, mime = 'application/json') {
  const url = URL.createObjectURL(new Blob([text], { type: mime }));
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

/** Nom de fichier sûr à partir d'un nom de projet. */
export function safeFileName(name: string): string {
  return (name.normalize('NFC').replace(/[^\p{L}\p{N} ._-]/gu, '').trim() || 'projet').slice(0, 80);
}
