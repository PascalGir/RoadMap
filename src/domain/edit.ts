/**
 * Règles d'édition des dates (spec §6, §6.0) — fonctions pures, sans mutation.
 * - origin devient 'user', sourceRef est conservé, certainty n'est jamais modifiée ;
 * - la précision est conservée si le déplacement se fait en unités entières de cette précision
 *   (calage sur la même unité), sinon elle devient 'day' ;
 * - sinon la durée en jours ouvrés est conservée.
 */
import type { WorkCalendar } from './calendar';
import { addDays, addUnits, endOfUnit, startOfUnit, diffDays, type ISODate } from './dates';
import { lastDay, type Activity, type DateValue, type Item, type Milestone } from './model';

export type SnapUnit = 'day' | 'week' | 'month' | 'off';

export const NON_WORKING_WARNING = 'tombe sur un jour non ouvré';

export function activitySpan(a: Activity): { start: ISODate; end: ISODate } | null {
  if (!a.start || !a.end) return null;
  return { start: a.start.date, end: lastDay(a.end) };
}

export function milestoneDate(m: Milestone): ISODate | null {
  return m.date ? lastDay(m.date) : null;
}

export function durationOf(a: Activity, cal: WorkCalendar): number | null {
  const s = activitySpan(a);
  return s ? cal.workingDaysBetween(s.start, s.end) : null;
}

function unitSpanDays(unit: 'week' | 'month', from: ISODate): ISODate {
  return unit === 'week' ? addDays(from, 7) : addUnits(from, 'month', 1);
}

/** Début d'unité le plus proche (le précédent en cas d'égalité). */
export function nearestUnitStart(d: ISODate, unit: 'week' | 'month'): ISODate {
  const s = startOfUnit(d, unit);
  const n = unitSpanDays(unit, s);
  return diffDays(s, d) <= diffDays(d, n) ? s : n;
}

/** Fin d'unité la plus proche (la précédente en cas d'égalité). */
export function nearestUnitEnd(d: ISODate, unit: 'week' | 'month'): ISODate {
  const e = endOfUnit(d, unit);
  const prev = addDays(startOfUnit(d, unit), -1);
  return diffDays(prev, d) <= diffDays(d, e) ? prev : e;
}

export function snapDate(d: ISODate, snap: SnapUnit, edge: 'start' | 'end' | 'point', cal: WorkCalendar): ISODate {
  if (snap === 'off') return d;
  if (snap === 'day') {
    return edge === 'start' ? cal.nextWorkingDay(d) : edge === 'end' ? cal.prevWorkingDay(d) : cal.nearestWorkingDay(d);
  }
  if (edge === 'start') return cal.nextWorkingDay(nearestUnitStart(d, snap));
  if (edge === 'end') return cal.prevWorkingDay(nearestUnitEnd(d, snap));
  return cal.nearestWorkingDay(nearestUnitStart(d, snap));
}

function asUserDay(prev: DateValue | null, date: ISODate): DateValue {
  const dv: DateValue = {
    date,
    precision: 'day',
    certainty: prev?.certainty ?? 'firm',
    origin: 'user',
  };
  if (prev?.sourceRef) dv.sourceRef = prev.sourceRef;
  return dv;
}

function asUserPeriod(prev: DateValue, unitStart: ISODate, unit: 'week' | 'month'): DateValue {
  const dv: DateValue = {
    date: unitStart,
    rangeEnd: endOfUnit(unitStart, unit),
    precision: prev.precision,
    certainty: prev.certainty,
    origin: 'user',
  };
  if (prev.sourceRef) dv.sourceRef = prev.sourceRef;
  return dv;
}

function countUnits(from: ISODate, to: ISODate, unit: 'week' | 'month'): number {
  if (unit === 'week') return Math.round(diffDays(startOfUnit(from, 'week'), startOfUnit(to, 'week')) / 7);
  const [fy, fm] = from.split('-').map(Number);
  const [ty, tm] = to.split('-').map(Number);
  return (ty - fy) * 12 + (tm - fm);
}

export function moveActivity(a: Activity, newStart: ISODate, cal: WorkCalendar, snap: SnapUnit): Activity {
  if (!a.start || !a.end) return a;
  if ((snap === 'week' || snap === 'month') && a.start.precision === snap && a.end.precision === snap) {
    const target = nearestUnitStart(newStart, snap);
    const k = countUnits(a.start.date, a.end.date, snap);
    return {
      ...a,
      start: asUserPeriod(a.start, target, snap),
      end: asUserPeriod(a.end, addUnits(target, snap, k), snap),
    };
  }
  const duration = Math.max(1, durationOf(a, cal) ?? 1);
  const s = snapDate(newStart, snap, 'start', cal);
  return { ...a, start: asUserDay(a.start, s), end: asUserDay(a.end, cal.endForDuration(s, duration)) };
}

export function resizeActivity(a: Activity, edge: 'start' | 'end', date: ISODate, cal: WorkCalendar, snap: SnapUnit): Activity {
  const span = activitySpan(a);
  if (!span) return a;
  const d = snapDate(date, snap, edge, cal);
  const start = edge === 'start' ? d : span.start;
  const end = edge === 'end' ? d : span.end;
  if (end < start || cal.workingDaysBetween(start, end) < 1) return a;
  return edge === 'start' ? { ...a, start: asUserDay(a.start, d) } : { ...a, end: asUserDay(a.end, d) };
}

export function setDuration(a: Activity, days: number, cal: WorkCalendar): Activity {
  if (!a.start || !Number.isInteger(days) || days < 1) return a;
  return { ...a, end: asUserDay(a.end, cal.endForDuration(a.start.date, days)) };
}

export function placeUndated(a: Activity, start: ISODate, days: number, cal: WorkCalendar): Activity {
  const s = cal.nextWorkingDay(start);
  return { ...a, start: asUserDay(a.start, s), end: asUserDay(a.end, cal.endForDuration(s, Math.max(1, days))) };
}

export function moveMilestone(m: Milestone, date: ISODate, cal: WorkCalendar, snap: SnapUnit): Milestone {
  if (m.date && (snap === 'week' || snap === 'month') && m.date.precision === snap) {
    // Le marqueur est dessiné en fin de période : on retient la fin d'unité la plus proche.
    return { ...m, date: asUserPeriod(m.date, startOfUnit(nearestUnitEnd(date, snap), snap), snap) };
  }
  return { ...m, date: asUserDay(m.date, snapDate(date, snap, 'point', cal)) };
}

export function nonWorkingWarning(item: Item, cal: WorkCalendar): string | null {
  const days: DateValue[] =
    item.kind === 'milestone' ? (item.date ? [item.date] : []) : [item.start, item.end].filter((x): x is DateValue => !!x);
  const bad = days.some(dv => dv.precision === 'day' && !cal.isWorkingDay(dv.date));
  return bad ? NON_WORKING_WARNING : null;
}

/**
 * Décale un groupe d'éléments (bande de phase) d'un même écart : le calage s'applique une seule fois à l'écart,
 * jamais élément par élément, pour garder le planning interne de la phase (spec §6).
 * Un décalage d'un nombre entier de mois conserve la précision « mois » ; sinon les dates passent au jour.
 */
export function shiftItems(items: Item[], dd: number, cal: WorkCalendar, snap: SnapUnit): Item[] {
  const starts = items
    .map(it => (it.kind === 'milestone' ? it.date?.date : it.start?.date))
    .filter((d): d is ISODate => !!d)
    .sort();
  const ref = starts[0];
  if (!ref || dd === 0) return items;
  let delta = snap === 'week' ? Math.round(dd / 7) * 7 : dd;
  let months: number | null = null;
  const k = Math.round(dd / 30.44);
  if (k !== 0) {
    const exact = diffDays(ref, addUnits(ref, 'month', k));
    if (snap === 'month' || Math.abs(exact - dd) <= 1) { months = k; delta = exact; }
  } else if (snap === 'month') {
    return items;
  }
  if (delta === 0) return items;
  return items.map(it => {
    if (it.kind === 'milestone') {
      if (!it.date) return it;
      if (months !== null && it.date.precision === 'month') {
        return { ...it, date: asUserPeriod(it.date, startOfUnit(addUnits(it.date.date, 'month', months), 'month'), 'month') };
      }
      return moveMilestone(it, addDays(lastDay(it.date), delta), cal, 'day');
    }
    if (!it.start || !it.end) return it;
    if (months !== null && it.start.precision === 'month' && it.end.precision === 'month') {
      return {
        ...it,
        start: asUserPeriod(it.start, startOfUnit(addUnits(it.start.date, 'month', months), 'month'), 'month'),
        end: asUserPeriod(it.end, startOfUnit(addUnits(it.end.date, 'month', months), 'month'), 'month'),
      };
    }
    return moveActivity(it, addDays(it.start.date, delta), cal, 'day');
  });
}
