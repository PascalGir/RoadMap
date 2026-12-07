import { z } from 'zod';
import { isISODate } from './dates';
import { wouldCreateCycle } from './dependencies';
import { isSafeUrl, lastDay, type Project, type ViewSettings } from './model';

const isoDate = z.string().refine(isISODate, { message: 'date invalide (attendu AAAA-MM-JJ)' });
const id = z.string().min(1);

const SourceRefSchema = z.object({ sourceId: id, start: z.number(), end: z.number(), excerpt: z.string() });
const DateValueSchema = z.object({
  date: isoDate,
  rangeEnd: isoDate.optional(),
  precision: z.enum(['day', 'week', 'month_part', 'month', 'quarter', 'semester', 'year']),
  certainty: z.enum(['firm', 'estimated']),
  origin: z.enum(['user', 'text', 'inferred']),
  sourceRef: SourceRefSchema.optional(),
});
const LinkSchema = z.object({ id, url: z.string(), label: z.string().optional() });
const CommentSchema = z.object({ id, text: z.string(), createdAt: z.string() });
const StatusSchema = z.enum(['todo', 'in_progress', 'done', 'blocked', 'cancelled']);

const common = {
  id,
  name: z.string(),
  description: z.string().optional(),
  phaseId: id.optional(),
  lotId: id.optional(),
  owner: z.string().optional(),
  status: StatusSchema.optional(),
  color: z.string().optional(),
  links: z.array(LinkSchema),
  comments: z.array(CommentSchema),
  order: z.number(),
  sourceRef: SourceRefSchema.optional(),
  notes: z.string().optional(),
  durationHint: z.number().int().min(1).max(10_000).optional(),
};

const ActivitySchema = z.object({
  ...common,
  kind: z.literal('activity'),
  type: z.string().optional(),
  start: DateValueSchema.nullable(),
  end: DateValueSchema.nullable(),
  parentId: id.optional(),
  priority: z.enum(['high', 'medium', 'low']).optional(),
});

const MilestoneSchema = z.object({
  ...common,
  kind: z.literal('milestone'),
  date: DateValueSchema.nullable(),
  category: z.string().optional(),
  major: z.boolean(),
  shape: z.enum(['diamond', 'flag', 'star', 'circle']).optional(),
});

export const ProjectSchema = z.object({
  schemaVersion: z.literal(1),
  id,
  name: z.string(),
  description: z.string().optional(),
  startDate: isoDate.optional(),
  endDate: isoDate.optional(),
  calendar: z.object({
    weekendDays: z.array(z.number().int().min(0).max(6)),
    holidaySet: z.enum(['vd', 'none']),
    extraNonWorkingDays: z.array(z.object({ date: isoDate, label: z.string().optional() })),
  }),
  archived: z.boolean(),
  createdAt: z.string(),
  updatedAt: z.string(),
  sources: z.array(z.object({ id, text: z.string(), analyzedAt: z.string(), analyzerId: z.string() })),
  groups: z.array(z.object({ id, axis: z.enum(['phase', 'lot']), name: z.string(), color: z.string().optional(), order: z.number() })),
  items: z.array(z.discriminatedUnion('kind', [ActivitySchema, MilestoneSchema])),
  dependencies: z.array(z.object({
    id, fromId: id, toId: id,
    type: z.enum(['FS', 'SS', 'FF', 'SF']),
    origin: z.enum(['user', 'text']),
    sourceRef: SourceRefSchema.optional(),
  })),
  roadmaps: z.array(z.object({
    id,
    name: z.string(),
    filter: z.object({ phaseIds: z.array(id).optional(), lotIds: z.array(id).optional(), majorOnly: z.boolean().optional() }).optional(),
    activeView: z.enum(['gantt', 'timeline', 'executive', 'phases', 'lots', 'strategic']),
  })).min(1),
});

/** Contrôles d'intégrité qu'un schéma ne peut pas exprimer. Messages en français. */
export function checkIntegrity(p: Project): string[] {
  const errs: string[] = [];
  const ids = new Set<string>();
  for (const x of [...p.groups, ...p.items, ...p.dependencies]) {
    if (ids.has(x.id)) errs.push(`Identifiant en double : ${x.id}`);
    ids.add(x.id);
  }
  const groups = new Map(p.groups.map(g => [g.id, g]));
  const items = new Map(p.items.map(i => [i.id, i]));

  for (const it of p.items) {
    const label = `« ${it.name} »`;
    if (it.phaseId && groups.get(it.phaseId)?.axis !== 'phase') errs.push(`${label} : phase inexistante`);
    if (it.lotId && groups.get(it.lotId)?.axis !== 'lot') errs.push(`${label} : lot inexistant`);
    for (const l of it.links) if (!isSafeUrl(l.url)) errs.push(`${label} : lien non autorisé (${l.url})`);
    if (it.kind === 'activity') {
      if (it.start && it.end && lastDay(it.end) < it.start.date) errs.push(`${label} : fin avant le début`);
      if (it.parentId) {
        const parent = items.get(it.parentId);
        if (!parent || parent.kind !== 'activity') errs.push(`${label} : activité parente inexistante`);
        else if (parent.parentId) errs.push(`${label} : un seul niveau de sous-activité est autorisé`);
      }
    }
  }
  const seen: Project['dependencies'] = [];
  for (const d of p.dependencies) {
    if (!items.has(d.fromId) || !items.has(d.toId)) errs.push(`Dépendance ${d.id} : élément inexistant`);
    else if (wouldCreateCycle(seen, d.fromId, d.toId)) errs.push(`Dépendance ${d.id} : boucle de dépendances`);
    seen.push(d);
  }
  if (p.startDate && p.endDate && p.endDate < p.startDate) errs.push('Projet : fin avant le début');
  return errs;
}

export function parseProject(raw: unknown): { ok: true; project: Project } | { ok: false; errors: string[] } {
  const r = ProjectSchema.safeParse(raw);
  if (!r.success) {
    return { ok: false, errors: r.error.issues.map(i => `${i.path.join('.') || '(racine)'} : ${i.message}`) };
  }
  const project = r.data as Project;
  const errors = checkIntegrity(project);
  return errors.length ? { ok: false, errors } : { ok: true, project };
}

export const ViewSettingsSchema = z.object({
  theme: z.enum(['corporate', 'modern']),
  scale: z.enum(['day', 'week', 'month', 'quarter', 'semester', 'year']),
  zoom: z.number().finite().min(0.25).max(4),
  scrollDate: isoDate.optional(),
  groupBy: z.enum(['phase', 'lot', 'none']),
  visibleFields: z.object({ owner: z.boolean(), status: z.boolean(), dates: z.boolean(), links: z.boolean() }),
  snap: z.enum(['auto', 'day', 'week', 'month', 'off']),
  primaryColor: z.string().optional(),
});

/** Réglages d'affichage valides, ou null. */
export function parseViewSettings(raw: unknown): ViewSettings | null {
  const r = ViewSettingsSchema.safeParse(raw);
  return r.success ? (r.data as ViewSettings) : null;
}
