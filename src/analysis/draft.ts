/** Brouillon éditable de la grille de validation (spec §7.4) — opérations pures. */
import { createId, type DateValue, type Project } from '../domain/model';
import { normalizeName } from './entities';
import { PENDING_SOURCE, type AnalysisDraft, type AnalysisResult, type DraftRow, type Issue } from './types';

export function toDraft(r: AnalysisResult, existing?: Project): AnalysisDraft {
  const rows: DraftRow[] = [];
  for (const g of r.groups) {
    rows.push({
      key: g.value.id, kind: g.value.axis, name: g.value.name, start: null, end: null, date: null,
      phaseKey: null, lotKey: null, links: [], major: false, notes: [], issues: [], sourceRef: g.sourceRef,
      confidence: g.confidence, mergeMode: 'add',
    });
  }
  r.items.forEach((x, i) => {
    const v = x.value;
    const issues: Issue[] = r.issues.filter(is => is.itemIndex === i).map(({ itemIndex: _i, ...rest }) => rest);
    const row: DraftRow = {
      key: v.id, kind: v.kind, name: v.name,
      start: v.kind === 'activity' ? v.start : null,
      end: v.kind === 'activity' ? v.end : null,
      date: v.kind === 'milestone' ? v.date : null,
      phaseKey: v.phaseId ?? null, lotKey: v.lotId ?? null,
      links: v.links, major: v.kind === 'milestone' ? v.major : false,
      notes: x.notes ?? [], issues, sourceRef: x.sourceRef, confidence: x.confidence, mergeMode: 'add',
      ...(v.owner ? { owner: v.owner } : {}),
      ...(v.status ? { status: v.status } : {}),
      ...(v.kind === 'activity' && v.priority ? { priority: v.priority } : {}),
      ...(v.kind === 'activity' && v.durationHint ? { durationHint: v.durationHint } : {}),
    };
    if (existing) {
      const dup = existing.items.find(e => e.kind === v.kind && normalizeName(e.name) === normalizeName(v.name));
      if (dup) {
        row.duplicateOf = dup.id;
        row.issues = [...row.issues, { kind: 'possible_duplicate', message: `Un élément « ${dup.name} » existe déjà dans le projet.` }];
      }
    }
    rows.push(row);
  });
  return {
    projectName: r.projectName?.value ?? '',
    projectNameConfidence: r.projectName?.confidence ?? null,
    projectStart: r.projectStart?.value ?? null,
    projectEnd: r.projectEnd?.value ?? null,
    rows,
    dependencies: r.dependencies.map(dep => ({ key: dep.value.id, fromKey: dep.value.fromId, toKey: dep.value.toId, type: 'FS', sourceRef: dep.sourceRef })),
    issues: r.issues.filter(i => i.itemIndex === undefined),
  };
}

const isGroupKind = (k: DraftRow['kind']) => k === 'phase' || k === 'lot';

export function updateRow(d: AnalysisDraft, key: string, patch: Partial<DraftRow>): AnalysisDraft {
  return { ...d, rows: d.rows.map(r => (r.key === key ? { ...r, ...patch } : r)) };
}

export function setRowKind(d: AnalysisDraft, key: string, kind: DraftRow['kind']): AnalysisDraft {
  const row = d.rows.find(r => r.key === key);
  if (!row || row.kind === kind) return d;
  let next: DraftRow = { ...row, kind };
  let rows = d.rows;
  let deps = d.dependencies;
  if (kind === 'milestone' && row.kind === 'activity') {
    next = { ...next, date: row.end ?? row.start, start: null, end: null, major: true };
  } else if (kind === 'activity' && row.kind === 'milestone') {
    next = { ...next, start: row.date ? { ...row.date } : null, end: row.date ? { ...row.date } : null, date: null, major: false };
  } else if (isGroupKind(kind)) {
    next = { ...next, start: null, end: null, date: null, phaseKey: null, lotKey: null };
    deps = deps.filter(x => x.fromKey !== key && x.toKey !== key);
    if (isGroupKind(row.kind)) {
      // phase ↔ lot : les éléments suivent leur groupe sur le bon axe.
      rows = rows.map(r => {
        if (row.kind === 'phase' && r.phaseKey === key) return { ...r, phaseKey: null, lotKey: key };
        if (row.kind === 'lot' && r.lotKey === key) return { ...r, lotKey: null, phaseKey: key };
        return r;
      });
    }
  } else {
    // groupe → élément : les éléments du groupe sont détachés.
    rows = rows.map(r => ({ ...r, phaseKey: r.phaseKey === key ? null : r.phaseKey, lotKey: r.lotKey === key ? null : r.lotKey }));
  }
  return { ...d, rows: rows.map(r => (r.key === key ? next : r)), dependencies: deps };
}

export function removeRow(d: AnalysisDraft, key: string): AnalysisDraft {
  return {
    ...d,
    rows: d.rows.filter(r => r.key !== key).map(r => ({
      ...r, phaseKey: r.phaseKey === key ? null : r.phaseKey, lotKey: r.lotKey === key ? null : r.lotKey,
    })),
    dependencies: d.dependencies.filter(x => x.fromKey !== key && x.toKey !== key),
  };
}

const DEFAULT_NAMES: Record<DraftRow['kind'], string> = {
  activity: 'Nouvelle activité', milestone: 'Nouveau jalon', phase: 'Nouvelle phase', lot: 'Nouveau lot',
};

export function addRow(d: AnalysisDraft, kind: DraftRow['kind']): AnalysisDraft {
  const row: DraftRow = {
    key: createId(), kind, name: DEFAULT_NAMES[kind], start: null, end: null, date: null, phaseKey: null, lotKey: null,
    links: [], major: kind === 'milestone', notes: [], issues: [],
    sourceRef: { sourceId: PENDING_SOURCE, start: 0, end: 0, excerpt: '' }, confidence: 'high', mergeMode: 'add',
  };
  return { ...d, rows: [...d.rows, row] };
}

export function mergeRows(d: AnalysisDraft, keepKey: string, otherKey: string): AnalysisDraft {
  const keep = d.rows.find(r => r.key === keepKey);
  const other = d.rows.find(r => r.key === otherKey);
  if (!keep || !other || keepKey === otherKey) return d;
  const fill = <K extends keyof DraftRow>(k: K): DraftRow[K] => (keep[k] === undefined || keep[k] === null || keep[k] === '' ? other[k] : keep[k]);
  const merged: DraftRow = {
    ...keep,
    start: fill('start'), end: fill('end'), date: fill('date'),
    phaseKey: fill('phaseKey'), lotKey: fill('lotKey'),
    owner: fill('owner'), status: fill('status'), priority: fill('priority'), durationHint: fill('durationHint'),
    links: [...keep.links, ...other.links.filter(l => !keep.links.some(k => k.url === l.url))],
    notes: [...keep.notes, ...other.notes.filter(n => !keep.notes.includes(n))],
    issues: [...keep.issues, ...other.issues.filter(i => i.kind !== 'contradiction' && !keep.issues.some(k => k.kind === i.kind))],
  };
  for (const k of ['owner', 'status', 'priority', 'durationHint'] as const) if (merged[k] === undefined) delete merged[k];
  const seen = new Set<string>();
  const dependencies = d.dependencies
    .map(x => ({ ...x, fromKey: x.fromKey === otherKey ? keepKey : x.fromKey, toKey: x.toKey === otherKey ? keepKey : x.toKey }))
    .filter(x => {
      const id = `${x.fromKey}>${x.toKey}`;
      if (x.fromKey === x.toKey || seen.has(id)) return false;
      seen.add(id);
      return true;
    });
  return {
    ...d,
    rows: d.rows.filter(r => r.key !== otherKey).map(r => (r.key === keepKey ? merged : {
      ...r, phaseKey: r.phaseKey === otherKey ? keepKey : r.phaseKey, lotKey: r.lotKey === otherKey ? keepKey : r.lotKey,
    })),
    dependencies,
  };
}

export function acceptInferredDates(d: AnalysisDraft): AnalysisDraft {
  return { ...d, rows: d.rows.map(r => ({ ...r, issues: r.issues.filter(i => i.kind !== 'inferred_year') })) };
}

export function draftSummary(d: AnalysisDraft) {
  const items = d.rows.filter(r => !isGroupKind(r.kind));
  const has = (r: DraftRow, k: Issue['kind']) => r.issues.some(i => i.kind === k);
  return {
    elements: items.length,
    inferred: items.filter(r => has(r, 'inferred_year')).length,
    contradictions: items.filter(r => has(r, 'contradiction')).length,
    missing: items.filter(r => (r.kind === 'milestone' ? !r.date : !r.start || !r.end)).length,
    duplicates: items.filter(r => r.duplicateOf).length,
  };
}

/** Nouvelle DateValue saisie dans la grille (jour précis, origine utilisateur). */
export function userDate(prev: DateValue | null, date: string): DateValue {
  return { date, precision: 'day', certainty: prev?.certainty ?? 'firm', origin: 'user', ...(prev?.sourceRef ? { sourceRef: prev.sourceRef } : {}) };
}
