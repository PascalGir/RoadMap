import type { CalendarConfig } from './calendar';
import type { ISODate, TimeUnit } from './dates';

export type { ISODate } from './dates';
export type ID = string;

export const CURRENT_SCHEMA_VERSION = 1;

/** Une date et ce qu'on sait d'elle. */
export interface DateValue {
  /** Début de la période (= le jour si precision 'day'). */
  date: ISODate;
  /** Fin de la période si precision ≠ 'day'. */
  rangeEnd?: ISODate;
  precision: 'day' | 'week' | 'month_part' | 'month' | 'quarter' | 'semester' | 'year';
  certainty: 'firm' | 'estimated';
  origin: 'user' | 'text' | 'inferred';
  sourceRef?: SourceRef;
}

export interface SourceText { id: ID; text: string; analyzedAt: string; analyzerId: string }
export interface SourceRef { sourceId: ID; start: number; end: number; excerpt: string }

export interface Link { id: ID; url: string; label?: string }
export interface Comment { id: ID; text: string; createdAt: string }

export type Status = 'todo' | 'in_progress' | 'done' | 'blocked' | 'cancelled';
export type Priority = 'high' | 'medium' | 'low';

export interface Group {
  id: ID;
  axis: 'phase' | 'lot';
  name: string;
  color?: string;
  order: number;
}

export interface Activity {
  id: ID; kind: 'activity';
  name: string; description?: string; type?: string;
  start: DateValue | null;
  end: DateValue | null;
  phaseId?: ID; lotId?: ID;
  parentId?: ID;
  owner?: string; status?: Status; priority?: Priority;
  color?: string;
  links: Link[]; comments: Comment[];
  order: number;
  sourceRef?: SourceRef;
  /** Remarques issues de l'analyse du texte (lecture seule dans l'interface). */
  notes?: string;
  /** Durée lue dans le texte, en jours ouvrés (utilisée quand on planifie l'élément). */
  durationHint?: number;
}

export type MilestoneShape = 'diamond' | 'flag' | 'star' | 'circle';

export interface Milestone {
  id: ID; kind: 'milestone';
  name: string; description?: string;
  date: DateValue | null;
  category?: string;
  major: boolean;
  phaseId?: ID; lotId?: ID;
  owner?: string; status?: Status;
  color?: string; shape?: MilestoneShape;
  links: Link[]; comments: Comment[];
  order: number;
  sourceRef?: SourceRef;
  notes?: string;
  durationHint?: number;
}

export type Item = Activity | Milestone;

export interface Dependency {
  id: ID; fromId: ID; toId: ID;
  type: 'FS' | 'SS' | 'FF' | 'SF';
  origin: 'user' | 'text';
  sourceRef?: SourceRef;
}

export type ViewKind = 'gantt' | 'timeline' | 'executive' | 'phases' | 'lots' | 'strategic';

export interface Roadmap {
  id: ID; name: string;
  filter?: { phaseIds?: ID[]; lotIds?: ID[]; majorOnly?: boolean };
  activeView: ViewKind;
}

export interface Project {
  schemaVersion: 1;
  id: ID; name: string; description?: string;
  startDate?: ISODate; endDate?: ISODate;
  calendar: CalendarConfig;
  archived: boolean;
  createdAt: string; updatedAt: string;
  sources: SourceText[];
  groups: Group[];
  items: Item[];
  dependencies: Dependency[];
  roadmaps: Roadmap[];
}

export interface ViewSettings {
  theme: 'corporate' | 'modern';
  scale: TimeUnit;
  zoom: number; scrollDate?: ISODate;
  groupBy: 'phase' | 'lot' | 'none';
  visibleFields: { owner: boolean; status: boolean; dates: boolean; links: boolean };
  snap: 'auto' | 'day' | 'week' | 'month' | 'off';
  primaryColor?: string;
}

export function createId(): ID {
  return crypto.randomUUID();
}

export function nowStamp(): string {
  return new Date().toISOString();
}

export function newProject(name: string, opts: { startDate?: ISODate; endDate?: ISODate } = {}): Project {
  const now = nowStamp();
  const p: Project = {
    schemaVersion: 1,
    id: createId(),
    name,
    calendar: { weekendDays: [6, 0], holidaySet: 'vd', extraNonWorkingDays: [] },
    archived: false,
    createdAt: now,
    updatedAt: now,
    sources: [],
    groups: [],
    items: [],
    dependencies: [],
    roadmaps: [{ id: createId(), name: 'Globale', activeView: 'gantt' }],
  };
  if (opts.startDate) p.startDate = opts.startDate;
  if (opts.endDate) p.endDate = opts.endDate;
  return p;
}

export function newActivity(p: Partial<Activity> & { name: string }): Activity {
  return { start: null, end: null, links: [], comments: [], order: 0, ...p, id: p.id ?? createId(), kind: 'activity' };
}

export function newMilestone(p: Partial<Milestone> & { name: string }): Milestone {
  return { date: null, major: false, links: [], comments: [], order: 0, ...p, id: p.id ?? createId(), kind: 'milestone' };
}

export function newGroup(axis: 'phase' | 'lot', name: string, order: number): Group {
  return { id: createId(), axis, name, order };
}

export function defaultViewSettings(): ViewSettings {
  return {
    theme: 'corporate',
    scale: 'week',
    zoom: 1,
    groupBy: 'phase',
    visibleFields: { owner: true, status: true, dates: true, links: true },
    snap: 'auto',
  };
}

export function firmDay(date: ISODate): DateValue {
  return { date, precision: 'day', certainty: 'firm', origin: 'user' };
}

/** Fin effective d'une DateValue (fin de période si imprécise). */
export function lastDay(dv: DateValue): ISODate {
  return dv.rangeEnd ?? dv.date;
}

export function isSafeUrl(url: string): boolean {
  try {
    const u = new URL(url);
    return u.protocol === 'http:' || u.protocol === 'https:';
  } catch {
    return false;
  }
}

export const STATUS_LABELS: Record<Status, string> = {
  todo: 'À faire', in_progress: 'En cours', done: 'Terminé', blocked: 'Bloqué', cancelled: 'Annulé',
};
export const PRIORITY_LABELS: Record<Priority, string> = { high: 'Haute', medium: 'Moyenne', low: 'Basse' };
