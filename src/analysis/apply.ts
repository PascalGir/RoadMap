/** Transformation du brouillon validé en données de projet (fonction pure). */
import { wouldCreateCycle } from '../domain/dependencies';
import {
  createId, lastDay, newActivity, newMilestone,
  type Activity, type DateValue, type Group, type ID, type Item, type Milestone, type Project,
} from '../domain/model';
import { normalizeName } from './entities';
import { PENDING_SOURCE, type AnalysisDraft, type DraftRow } from './types';

const isEmpty = (v: unknown) => v === undefined || v === null || v === '';

export function applyAnalysis(p0: Project, d0: AnalysisDraft, sourceText: string, analyzerId: string, now: string): Project {
  const p: Project = structuredClone(p0);
  const sourceId = createId();
  // Remplace l'identifiant provisoire de source partout dans le brouillon.
  const d: AnalysisDraft = JSON.parse(JSON.stringify(d0).split(`"sourceId":"${PENDING_SOURCE}"`).join(`"sourceId":"${sourceId}"`));
  p.sources.push({ id: sourceId, text: sourceText, analyzedAt: now, analyzerId });

  const usedIds = new Set<ID>([...p.items.map(i => i.id), ...p.groups.map(g => g.id), ...p.dependencies.map(x => x.id)]);
  const freshId = (wanted: string) => (usedIds.has(wanted) ? createId() : wanted);
  const keyToId = new Map<string, ID>();

  // Groupes : réutilise un groupe existant de même axe et même nom.
  for (const r of d.rows.filter(r => r.kind === 'phase' || r.kind === 'lot')) {
    const axis = r.kind as Group['axis'];
    const found = p.groups.find(g => g.axis === axis && normalizeName(g.name) === normalizeName(r.name));
    if (found) { keyToId.set(r.key, found.id); continue; }
    const g: Group = { id: freshId(r.key), axis, name: r.name.trim() || (axis === 'phase' ? 'Phase' : 'Lot'), order: Math.max(-1, ...p.groups.filter(x => x.axis === axis).map(x => x.order)) + 1 };
    usedIds.add(g.id);
    p.groups.push(g);
    keyToId.set(r.key, g.id);
  }

  const groupId = (key: string | null, axis: 'phase' | 'lot'): ID | undefined => {
    if (!key) return undefined;
    const id = keyToId.get(key);
    return id && p.groups.some(g => g.id === id && g.axis === axis) ? id : undefined;
  };

  let order = Math.max(-1, ...p.items.map(i => i.order)) + 1;
  for (const r of d.rows.filter(r => r.kind === 'activity' || r.kind === 'milestone')) {
    const target = r.duplicateOf && r.mergeMode === 'merge' ? p.items.find(i => i.id === r.duplicateOf) : undefined;
    if (target) {
      mergeInto(target, r, groupId(r.phaseKey, 'phase'), groupId(r.lotKey, 'lot'));
      keyToId.set(r.key, target.id);
      continue;
    }
    const base = {
      id: freshId(r.key),
      name: r.name.trim() || (r.kind === 'milestone' ? 'Jalon' : 'Activité'),
      links: r.links.map(l => ({ ...l })),
      order: order++,
      sourceRef: r.sourceRef,
      ...(r.owner ? { owner: r.owner } : {}),
      ...(r.status ? { status: r.status } : {}),
      ...(groupId(r.phaseKey, 'phase') ? { phaseId: groupId(r.phaseKey, 'phase') } : {}),
      ...(groupId(r.lotKey, 'lot') ? { lotId: groupId(r.lotKey, 'lot') } : {}),
      ...(r.notes.length ? { notes: r.notes.join(' · ') } : {}),
      ...(r.durationHint ? { durationHint: r.durationHint } : {}),
    };
    // Jamais de plage inversée : une fin avant le début est ramenée au début.
    const end = r.start && r.end && lastDay(r.end) < r.start.date ? { ...r.start } : r.end;
    const item: Item = r.kind === 'milestone'
      ? newMilestone({ ...base, date: r.date, major: r.major })
      : newActivity({ ...base, start: r.start, end, ...(r.priority ? { priority: r.priority } : {}) });
    usedIds.add(item.id);
    p.items.push(item);
    keyToId.set(r.key, item.id);
  }

  for (const dep of d.dependencies) {
    const fromId = keyToId.get(dep.fromKey);
    const toId = keyToId.get(dep.toKey);
    if (!fromId || !toId || fromId === toId) continue;
    if (!p.items.some(i => i.id === fromId) || !p.items.some(i => i.id === toId)) continue;
    if (p.dependencies.some(x => x.fromId === fromId && x.toId === toId)) continue;
    if (wouldCreateCycle(p.dependencies, fromId, toId)) continue;
    p.dependencies.push({ id: freshId(dep.key), fromId, toId, type: 'FS', origin: 'text', sourceRef: dep.sourceRef });
  }

  if (!p.name.trim() && d.projectName.trim()) p.name = d.projectName.trim();
  // Bornes : on ne remplit qu'un champ vide, et jamais au prix d'une incohérence ; rien n'est supprimé.
  if (!p.startDate && d.projectStart && (!p.endDate || d.projectStart.date <= p.endDate)) p.startDate = d.projectStart.date;
  if (!p.endDate && d.projectEnd && (!p.startDate || lastDay(d.projectEnd) >= p.startDate)) p.endDate = lastDay(d.projectEnd);
  p.updatedAt = now;
  return p;
}

/** Fusion : ne remplit que les champs vides de l'élément existant ; ajoute liens et remarques. */
function mergeInto(target: Item, r: DraftRow, phaseId?: ID, lotId?: ID) {
  const t = target;
  // Valeurs du texte qui diffèrent de l'existant : conservées en remarque (spec §7.3).
  const kept: string[] = [];
  if (r.owner && t.owner && r.owner !== t.owner) kept.push(`resp. ${r.owner}`);
  if (r.status && t.status && r.status !== t.status) kept.push(`statut ${r.status}`);
  const fmt = (v: DateValue | null) => (v ? v.sourceRef?.excerpt || v.date : '');
  if (target.kind === 'activity' && target.start && r.start && (target.start.date !== r.start.date || (target.end && r.end && lastDay(target.end) !== lastDay(r.end)))) kept.push(fmt(r.start));
  if (target.kind === 'milestone' && target.date && r.date && lastDay(target.date) !== lastDay(r.date)) kept.push(fmt(r.date));
  if (kept.length) t.notes = [t.notes, `Texte (non repris) : ${kept.join(', ')}`].filter(Boolean).join(' · ');
  if (isEmpty(t.owner) && r.owner) t.owner = r.owner;
  if (isEmpty(t.status) && r.status) t.status = r.status;
  if (target.kind === 'activity') {
    const a = target as Activity;
    if (isEmpty(a.priority) && r.priority) a.priority = r.priority;
    if (!a.start && !a.end && r.start && r.end) { a.start = r.start; a.end = r.end; }
    if (isEmpty(a.durationHint) && r.durationHint) a.durationHint = r.durationHint;
  } else {
    const m = target as Milestone;
    if (!m.date && r.date) m.date = r.date;
  }
  if (isEmpty(t.phaseId) && phaseId) t.phaseId = phaseId;
  if (isEmpty(t.lotId) && lotId) t.lotId = lotId;
  for (const l of r.links) if (!t.links.some(x => x.url === l.url)) t.links.push({ ...l, id: createId() });
  if (r.notes.length) t.notes = [t.notes, ...r.notes].filter(Boolean).join(' · ');
}
