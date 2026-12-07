/**
 * Dates civiles 'YYYY-MM-DD'. Toute l'arithmétique passe par l'UTC pour
 * qu'un changement d'heure ne décale jamais une date d'un jour.
 */
export type ISODate = string;
export type TimeUnit = 'day' | 'week' | 'month' | 'quarter' | 'semester' | 'year';

const MS_PER_DAY = 86_400_000;

function toUTC(d: ISODate): number {
  const [y, m, day] = d.split('-').map(Number);
  return Date.UTC(y, m - 1, day);
}

function fromUTC(ms: number): ISODate {
  const dt = new Date(ms);
  const y = dt.getUTCFullYear();
  const m = String(dt.getUTCMonth() + 1).padStart(2, '0');
  const d = String(dt.getUTCDate()).padStart(2, '0');
  return `${String(y).padStart(4, '0')}-${m}-${d}`;
}

export function makeDate(year: number, month1: number, day: number): ISODate {
  return fromUTC(Date.UTC(year, month1 - 1, day));
}

export function parts(d: ISODate): { y: number; m: number; d: number } {
  const [y, m, day] = d.split('-').map(Number);
  return { y, m, d: day };
}

export function isISODate(s: unknown): s is ISODate {
  if (typeof s !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(s)) return false;
  return fromUTC(toUTC(s)) === s;
}

export function addDays(d: ISODate, n: number): ISODate {
  return fromUTC(toUTC(d) + n * MS_PER_DAY);
}

/** b − a, en jours. */
export function diffDays(a: ISODate, b: ISODate): number {
  return Math.round((toUTC(b) - toUTC(a)) / MS_PER_DAY);
}

export function compareISO(a: ISODate, b: ISODate): -1 | 0 | 1 {
  return a < b ? -1 : a > b ? 1 : 0;
}

export function minISO(a: ISODate, b: ISODate): ISODate {
  return a <= b ? a : b;
}

export function maxISO(a: ISODate, b: ISODate): ISODate {
  return a >= b ? a : b;
}

/** 0 = dimanche … 6 = samedi. */
export function dayOfWeek(d: ISODate): number {
  return new Date(toUTC(d)).getUTCDay();
}

export function isoWeek(d: ISODate): number {
  const dow = (dayOfWeek(d) + 6) % 7; // 0 = lundi
  const thursday = addDays(d, 3 - dow);
  const { y } = parts(thursday);
  return Math.floor(diffDays(makeDate(y, 1, 1), thursday) / 7) + 1;
}

export function formatFr(d: ISODate): string {
  const { y, m, d: day } = parts(d);
  return `${String(day).padStart(2, '0')}.${String(m).padStart(2, '0')}.${y}`;
}

/** Accepte jj.mm.aaaa, j.m.aaaa, jj/mm/aaaa ; renvoie null si invalide. */
export function parseFr(s: string): ISODate | null {
  const m = /^\s*(\d{1,2})[./-](\d{1,2})[./-](\d{4})\s*$/.exec(s);
  if (!m) return null;
  const iso = `${m[3]}-${m[2].padStart(2, '0')}-${m[1].padStart(2, '0')}`;
  return isISODate(iso) ? iso : null;
}

const MONTHS_PER: Partial<Record<TimeUnit, number>> = { month: 1, quarter: 3, semester: 6, year: 12 };

export function startOfUnit(d: ISODate, u: TimeUnit): ISODate {
  if (u === 'day') return d;
  if (u === 'week') return addDays(d, -((dayOfWeek(d) + 6) % 7));
  const { y, m } = parts(d);
  const span = MONTHS_PER[u]!;
  const startMonth = Math.floor((m - 1) / span) * span + 1;
  return makeDate(y, startMonth, 1);
}

export function endOfUnit(d: ISODate, u: TimeUnit): ISODate {
  if (u === 'day') return d;
  if (u === 'week') return addDays(startOfUnit(d, 'week'), 6);
  const start = parts(startOfUnit(d, u));
  return makeDate(start.y, start.m + MONTHS_PER[u]!, 0);
}

export function addUnits(d: ISODate, u: TimeUnit, n: number): ISODate {
  if (u === 'day') return addDays(d, n);
  if (u === 'week') return addDays(d, 7 * n);
  const { y, m, d: day } = parts(d);
  const total = m - 1 + n * MONTHS_PER[u]!;
  const ty = y + Math.floor(total / 12);
  const tm = ((total % 12) + 12) % 12 + 1;
  const last = parts(makeDate(ty, tm + 1, 0)).d;
  return makeDate(ty, tm, Math.min(day, last));
}

export function todayISO(): ISODate {
  const now = new Date();
  return makeDate(now.getFullYear(), now.getMonth() + 1, now.getDate());
}
