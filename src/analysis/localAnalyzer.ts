/**
 * Moteur d'analyse local à règles (spec §7.2–7.3). Aucune date n'est inventée :
 * chaque valeur pointe vers le passage du texte qui la justifie.
 */
import { createWorkCalendar, type WorkCalendar } from '../domain/calendar';
import { addDays, parts, type ISODate } from '../domain/dates';
import {
  createId, lastDay, newActivity, newGroup, newMilestone,
  type Activity, type DateValue, type Dependency, type Group, type ID, type Milestone, type SourceRef,
} from '../domain/model';
import { analyzeSentence, normalizeName, type SentenceInfo } from './entities';
import { normalizeText, segment } from './segment';
import { findTemporal, uncertaintyIn, type TemporalHit } from './temporal';
import {
  PENDING_SOURCE, type AnalysisResult, type Analyzer, type AnalyzerContext, type Extracted, type Issue,
} from './types';

const DEFAULT_CAL = createWorkCalendar({ weekendDays: [6, 0], holidaySet: 'vd', extraNonWorkingDays: [] });

function ref(text: string, start: number, end: number): SourceRef {
  return { sourceId: PENDING_SOURCE, start, end, excerpt: text.slice(start, end) };
}

function dateValues(h: TemporalHit, sentence: string, text: string, offset: number): { start: DateValue; end: DateValue } | null {
  if (!h.from || !h.to) return null;
  const certainty: DateValue['certainty'] = h.floating || uncertaintyIn(sentence) ? 'estimated' : 'firm';
  const origin: DateValue['origin'] = h.yearExplicit ? 'text' : 'inferred';
  const sourceRef = ref(text, offset + h.start, offset + h.end);
  if (h.precision === 'day') {
    return {
      start: { date: h.from, precision: 'day', certainty, origin, sourceRef },
      end: { date: h.to, precision: 'day', certainty, origin, sourceRef },
    };
  }
  const v: DateValue = { date: h.from, rangeEnd: h.to, precision: h.precision, certainty, origin, sourceRef };
  return { start: v, end: { ...v } };
}

function describe(dv: DateValue | null): string {
  if (!dv) return 'sans date';
  return dv.sourceRef?.excerpt ?? dv.date;
}

interface Pending {
  item: Activity | Milestone;
  sourceRef: SourceRef;
  notes: string[];
  issues: Issue[];
  hints: SentenceInfo['dependencyHints'];
  hintRef: SourceRef;
  relative?: { workingDays: number; label: string };
}

export function analyzeText(raw: string, ctx: AnalyzerContext, cal: WorkCalendar = DEFAULT_CAL): AnalysisResult {
  const text = normalizeText(raw);
  const result: AnalysisResult = { groups: [], items: [], dependencies: [], issues: [] };
  const pending: Pending[] = [];
  const byKey = new Map<string, Pending>();
  const groupsByKey = new Map<string, Extracted<Group>>();
  let year: number | null = ctx.projectStart ? parts(ctx.projectStart).y : null;

  const groupFor = (axis: 'phase' | 'lot', name: string, sref: SourceRef): Group => {
    const key = `${axis}|${normalizeName(name)}`;
    const existing = groupsByKey.get(key);
    if (existing) return existing.value;
    const g = newGroup(axis, name, result.groups.filter(x => x.value.axis === axis).length);
    const ex: Extracted<Group> = { value: g, confidence: 'high', sourceRef: sref };
    groupsByKey.set(key, ex);
    result.groups.push(ex);
    return g;
  };

  for (const seg of segment(text)) {
    const s = seg.text;
    const hits = findTemporal(s, year);
    for (const h of hits) if (h.yearExplicit && h.year) year = h.year;
    const info = analyzeSentence(s, hits);
    const sentenceRef = ref(text, seg.start, seg.end);

    if (info.projectName && !result.projectName) {
      result.projectName = { value: info.projectName, confidence: info.projectNameConfidence ?? 'low', sourceRef: sentenceRef };
    }
    const dated = hits.filter(h => !h.relative);
    const relative = hits.find(h => h.relative)?.relative;
    const first = dated[0] ? dateValues(dated[0], s, text, seg.start) : null;
    const last = dated.length ? dateValues(dated[dated.length - 1], s, text, seg.start) : null;
    const missingYear = dated.some(h => !h.from && !h.relative);

    if (info.kind === 'project') {
      if (first) {
        const target = info.projectBound === 'end' ? 'projectEnd' : 'projectStart';
        if (!result[target]) result[target] = { value: info.projectBound === 'end' ? last!.end : first.start, confidence: 'medium', sourceRef: sentenceRef };
      }
      continue;
    }
    if (info.kind === 'none' || !info.name) {
      if (info.urls.length) result.issues.push({ kind: 'ambiguous', message: 'Lien sans élément associé : il n’a pas été repris.', sourceRef: sentenceRef });
      continue;
    }

    let group: Group | null = null;
    if (info.kind === 'phase' || info.kind === 'lot') {
      group = groupFor(info.kind, info.name, sentenceRef);
      if (!first) continue; // un groupe sans date ne crée pas d'activité
    }

    const isMilestone = info.kind === 'milestone';
    const common = {
      name: info.name,
      links: info.urls.map(u => ({ id: createId(), url: u.url })),
      sourceRef: sentenceRef,
      ...(info.owner ? { owner: info.owner } : {}),
      ...(info.status ? { status: info.status } : {}),
      ...(group ? (group.axis === 'phase' ? { phaseId: group.id } : { lotId: group.id }) : {}),
    };
    const item: Activity | Milestone = isMilestone
      ? newMilestone({ ...common, date: first ? first.start : null, major: true })
      : newActivity({ ...common, start: first ? first.start : null, end: last ? last.end : null, ...(info.priority ? { priority: info.priority } : {}) });

    const issues: Issue[] = [];
    const notes: string[] = [];
    const dv0 = first?.start ?? null;
    if (dv0?.origin === 'inferred') issues.push({ kind: 'inferred_year', message: `Année déduite du contexte (${parts(dv0.date).y}).`, sourceRef: dv0.sourceRef });
    if (isMilestone && dv0 && dv0.precision !== 'day' && dv0.precision !== 'month_part') {
      issues.push({ kind: 'imprecise_date', message: `Date imprécise (${dv0.sourceRef?.excerpt}) : le jalon est placé en fin de période.`, sourceRef: dv0.sourceRef });
    }
    if (relative) {
      notes.push(`Durée : ${relative.label} (${relative.workingDays} j. ouvrés)`);
      if (!isMilestone) (item as Activity).durationHint = Math.min(10_000, relative.workingDays);
    }
    if (!first) {
      issues.push({
        kind: 'missing_date',
        message: missingYear ? 'Aucune année disponible : date laissée vide.'
          : relative ? 'Durée connue, mais sans date de référence précise.' : 'Aucune date dans le texte.',
        sourceRef: sentenceRef,
      });
    }
    // Hors des bornes du projet.
    const lo = dv0?.date;
    const hi = isMilestone ? (dv0 ? lastDay(dv0) : undefined) : last ? lastDay(last.end) : undefined;
    if ((ctx.projectStart && lo && lo < ctx.projectStart) || (ctx.projectEnd && hi && hi > ctx.projectEnd)) {
      issues.push({ kind: 'contradiction', message: 'Hors des dates de début et de fin du projet.', sourceRef: sentenceRef });
    }

    // Même élément déjà vu ?
    const key = `${isMilestone ? 'm' : 'a'}|${normalizeName(info.name)}`;
    const prev = byKey.get(key);
    if (prev) {
      const prevDates = JSON.stringify(prev.item.kind === 'milestone' ? [prev.item.date?.date, prev.item.date?.rangeEnd] : [prev.item.start?.date, prev.item.end && lastDay(prev.item.end)]);
      const curDates = JSON.stringify(item.kind === 'milestone' ? [item.date?.date, item.date?.rangeEnd] : [item.start?.date, item.end && lastDay(item.end)]);
      if (prevDates !== curDates && first) {
        prev.notes.push(`Autre date trouvée : ${describe(dv0)}`);
        prev.issues.push({ kind: 'contradiction', message: `Dates différentes pour « ${info.name} » : ${describe(prev.item.kind === 'milestone' ? prev.item.date : prev.item.start)} et ${describe(dv0)}. La première est retenue.`, sourceRef: sentenceRef });
      }
      prev.item.links.push(...item.links);
      prev.hints.push(...info.dependencyHints);
      continue;
    }
    const p: Pending = { item, sourceRef: sentenceRef, notes, issues, hints: [...info.dependencyHints], hintRef: sentenceRef, relative };
    pending.push(p);
    byKey.set(key, p);
  }

  // Dépendances explicites (cibles uniques) et durées relatives ancrées.
  const deps: Extracted<Dependency>[] = [];
  const seenDeps = new Set<string>();
  for (const p of pending) {
    for (const h of p.hints) {
      const t = normalizeName(h.targetText);
      const matches = pending.filter(o => o !== p && t && (normalizeName(o.item.name) === t || normalizeName(o.item.name).includes(t) || t.includes(normalizeName(o.item.name))));
      const exact = matches.filter(o => normalizeName(o.item.name) === t);
      const target = exact.length === 1 ? exact[0] : matches.length === 1 ? matches[0] : null;
      if (!target) {
        p.issues.push({ kind: 'unresolved_reference', message: `Dépendance non reconnue : « ${h.targetText} »${matches.length > 1 ? ' (plusieurs éléments possibles)' : ''}.`, sourceRef: p.hintRef });
        continue;
      }
      const [fromId, toId]: [ID, ID] = h.relation === 'after' ? [target.item.id, p.item.id] : [p.item.id, target.item.id];
      const k = `${fromId}>${toId}`;
      if (!seenDeps.has(k)) {
        seenDeps.add(k);
        deps.push({ value: { id: createId(), fromId, toId, type: 'FS', origin: 'text', sourceRef: p.hintRef }, confidence: 'medium', sourceRef: p.hintRef });
      }
      // Durée relative : dates calculées seulement si l'ancrage est précis au jour.
      if (h.relation === 'after' && p.relative && p.item.kind === 'activity' && !p.item.start) {
        const anchor = target.item.kind === 'milestone' ? target.item.date : target.item.end;
        if (anchor && anchor.precision === 'day') {
          const startDate: ISODate = cal.nextWorkingDay(addDays(lastDay(anchor), 1));
          const endDate = cal.endForDuration(startDate, p.relative.workingDays);
          const base = { precision: 'day' as const, certainty: 'estimated' as const, origin: 'inferred' as const, sourceRef: p.hintRef };
          p.item.start = { date: startDate, ...base };
          p.item.end = { date: endDate, ...base };
          p.notes.push(`Dates calculées à partir de « ${target.item.name} ».`);
          p.issues = p.issues.filter(i => i.kind !== 'missing_date');
        }
      }
    }
  }

  pending.forEach((p, i) => {
    if (p.notes.length) p.item.notes = p.notes.join(' · ');
    result.items.push({ value: p.item, confidence: 'medium', sourceRef: p.sourceRef, ...(p.notes.length ? { notes: p.notes } : {}) });
    for (const is of p.issues) result.issues.push({ ...is, itemIndex: i });
  });
  result.dependencies = deps;
  return result;
}

export const localRuleAnalyzer: Analyzer = {
  id: 'local-rules',
  analyze: async (text, ctx) => analyzeText(text, ctx),
};
