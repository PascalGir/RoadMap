import { addDays, dayOfWeek, diffDays, makeDate, parts, type ISODate } from './dates';

/** Durée maximale acceptée (jours ouvrés) : évite de figer l'onglet sur une saisie démesurée. */
export const MAX_DURATION_DAYS = 10_000;

export interface CalendarConfig {
  weekendDays: number[];
  holidaySet: 'vd' | 'none';
  extraNonWorkingDays: { date: ISODate; label?: string }[];
}

export interface WorkCalendar {
  isWorkingDay(d: ISODate): boolean;
  /** Raison pour laquelle le jour n'est pas ouvré, ou null s'il l'est. */
  nonWorkingLabel(d: ISODate): string | null;
  /** d lui-même s'il est ouvré. */
  nextWorkingDay(d: ISODate): ISODate;
  prevWorkingDay(d: ISODate): ISODate;
  /** En cas d'égalité, le suivant. */
  nearestWorkingDay(d: ISODate): ISODate;
  /** Nombre de jours ouvrés entre start et end inclus ; 0 si end < start. */
  workingDaysBetween(start: ISODate, end: ISODate): number;
  /** Date de fin telle que workingDaysBetween(start, fin) = days (start calé au jour ouvré suivant). */
  endForDuration(start: ISODate, days: number): ISODate;
}

/** Dimanche de Pâques (algorithme grégorien anonyme, Meeus/Jones/Butcher). */
export function easterSunday(year: number): ISODate {
  const a = year % 19;
  const b = Math.floor(year / 100);
  const c = year % 100;
  const d = Math.floor(b / 4);
  const e = b % 4;
  const f = Math.floor((b + 8) / 25);
  const g = Math.floor((b - f + 1) / 3);
  const h = (19 * a + b - d - g + 15) % 30;
  const i = Math.floor(c / 4);
  const k = c % 4;
  const l = (32 + 2 * e + 2 * i - h - k) % 7;
  const m = Math.floor((a + 11 * h + 22 * l) / 451);
  const month = Math.floor((h + l - 7 * m + 114) / 31);
  const day = ((h + l - 7 * m + 114) % 31) + 1;
  return makeDate(year, month, day);
}

const holidayCache = new Map<string, { date: ISODate; label: string }[]>();

/**
 * Jours fériés officiels du canton de Vaud.
 * À vérifier contre la source officielle cantonale (vd.ch) lors de chaque mise à jour.
 */
export function holidaysFor(year: number, set: 'vd' | 'none'): { date: ISODate; label: string }[] {
  if (set === 'none') return [];
  const key = `${set}-${year}`;
  const cached = holidayCache.get(key);
  if (cached) return cached;
  const easter = easterSunday(year);
  // Jeûne fédéral : 3e dimanche de septembre ; le lundi suivant est férié.
  const sept1 = makeDate(year, 9, 1);
  const firstSunday = addDays(sept1, (7 - dayOfWeek(sept1)) % 7);
  const list = [
    { date: makeDate(year, 1, 1), label: 'Nouvel An' },
    { date: makeDate(year, 1, 2), label: 'Saint-Berchtold' },
    { date: addDays(easter, -2), label: 'Vendredi saint' },
    { date: addDays(easter, 1), label: 'Lundi de Pâques' },
    { date: addDays(easter, 39), label: 'Ascension' },
    { date: addDays(easter, 50), label: 'Lundi de Pentecôte' },
    { date: makeDate(year, 8, 1), label: 'Fête nationale' },
    { date: addDays(firstSunday, 15), label: 'Lundi du Jeûne fédéral' },
    { date: makeDate(year, 12, 25), label: 'Noël' },
  ].sort((x, y) => (x.date < y.date ? -1 : 1));
  holidayCache.set(key, list);
  return list;
}

export function createWorkCalendar(cfg: CalendarConfig): WorkCalendar {
  const extra = new Map(cfg.extraNonWorkingDays.map(e => [e.date, e.label ?? 'Jour non ouvré']));
  const weekend = new Set(cfg.weekendDays);

  const nonWorkingLabel = (d: ISODate): string | null => {
    const x = extra.get(d);
    if (x) return x;
    const h = holidaysFor(parts(d).y, cfg.holidaySet).find(hd => hd.date === d);
    if (h) return h.label;
    if (weekend.has(dayOfWeek(d))) return 'Week-end';
    return null;
  };
  const isWorkingDay = (d: ISODate) => nonWorkingLabel(d) === null;
  // Garde-fou : un calendrier sans aucun jour ouvré ne doit pas boucler à l'infini.
  const hasWorkingDays = weekend.size < 7;

  const step = (d: ISODate, dir: 1 | -1): ISODate => {
    if (!hasWorkingDays) return d;
    let x = d;
    for (let i = 0; i < 3660 && !isWorkingDay(x); i++) x = addDays(x, dir);
    return x;
  };

  return {
    isWorkingDay,
    nonWorkingLabel,
    nextWorkingDay: d => step(d, 1),
    prevWorkingDay: d => step(d, -1),
    nearestWorkingDay(d) {
      if (isWorkingDay(d)) return d;
      const next = step(d, 1);
      const prev = step(d, -1);
      return diffDays(prev, d) < diffDays(d, next) ? prev : next;
    },
    workingDaysBetween(start, end) {
      if (end < start) return 0;
      let n = 0;
      for (let x = start; x <= end; x = addDays(x, 1)) if (isWorkingDay(x)) n++;
      return n;
    },
    endForDuration(start, days) {
      let x = step(start, 1);
      let count = 1;
      const target = Math.min(MAX_DURATION_DAYS, Math.max(1, days));
      while (count < target) {
        x = step(addDays(x, 1), 1);
        count++;
      }
      return x;
    },
  };
}
