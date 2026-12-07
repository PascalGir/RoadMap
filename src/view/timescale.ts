import { addDays, addUnits, diffDays, isoWeek, parts, dayOfWeek, startOfUnit, type ISODate, type TimeUnit } from '../domain/dates';
import type { SnapUnit } from '../domain/edit';

export const PX_PER_DAY: Record<TimeUnit, number> = { day: 40, week: 14, month: 4, quarter: 1.4, semester: 0.7, year: 0.35 };
export const ZOOM_MIN = 0.25;
export const ZOOM_MAX = 4;

export interface Tick { date: ISODate; x: number; label: string }

export interface TimeScale {
  origin: ISODate;
  unit: TimeUnit;
  pxPerDay: number;
  /** Bord gauche du jour. */
  dateToX(d: ISODate): number;
  /** Jour contenant x. */
  xToDate(x: number): ISODate;
  /** Largeur de start à end, fin incluse. */
  widthOf(start: ISODate, end: ISODate): number;
  ticks(start: ISODate, end: ISODate): { major: Tick[]; minor: Tick[] };
}

const MONTHS_LONG = ['janvier', 'février', 'mars', 'avril', 'mai', 'juin', 'juillet', 'août', 'septembre', 'octobre', 'novembre', 'décembre'];
const MONTHS_SHORT = ['janv.', 'févr.', 'mars', 'avr.', 'mai', 'juin', 'juil.', 'août', 'sept.', 'oct.', 'nov.', 'déc.'];
const DAYS_SHORT = ['di', 'lu', 'ma', 'me', 'je', 've', 'sa'];

const MAJOR_OF: Record<TimeUnit, TimeUnit | null> = {
  day: 'month', week: 'month', month: 'year', quarter: 'year', semester: 'year', year: null,
};

function labelFor(d: ISODate, u: TimeUnit, level: 'major' | 'minor'): string {
  const { y, m, d: day } = parts(d);
  switch (u) {
    case 'day': return `${DAYS_SHORT[dayOfWeek(d)]} ${day}`;
    case 'week': return `S${isoWeek(d)}`;
    case 'month': return level === 'major' ? `${MONTHS_LONG[m - 1]} ${y}` : MONTHS_SHORT[m - 1];
    case 'quarter': return `T${Math.floor((m - 1) / 3) + 1}`;
    case 'semester': return `S${m <= 6 ? 1 : 2}`;
    case 'year': return String(y);
  }
}

export function createTimeScale(origin: ISODate, scale: TimeUnit, zoom: number): TimeScale {
  const pxPerDay = PX_PER_DAY[scale] * Math.min(ZOOM_MAX, Math.max(ZOOM_MIN, zoom));
  const dateToX = (d: ISODate) => diffDays(origin, d) * pxPerDay;
  const xToDate = (x: number) => addDays(origin, Math.floor(x / pxPerDay));

  const unitTicks = (start: ISODate, end: ISODate, u: TimeUnit, level: 'major' | 'minor'): Tick[] => {
    const out: Tick[] = [];
    let cur = startOfUnit(start, u);
    for (let guard = 0; cur <= end && guard < 5000; guard++) {
      out.push({ date: cur, x: dateToX(cur), label: labelFor(cur, u, level) });
      cur = addUnits(cur, u, 1);
    }
    return out;
  };

  return {
    origin,
    unit: scale,
    pxPerDay,
    dateToX,
    xToDate,
    widthOf: (start, end) => (diffDays(start, end) + 1) * pxPerDay,
    ticks(start, end) {
      const majorUnit = MAJOR_OF[scale];
      return {
        major: majorUnit ? unitTicks(start, end, majorUnit, 'major') : [],
        minor: unitTicks(start, end, scale, 'minor'),
      };
    },
  };
}

export function autoSnap(scale: TimeUnit): SnapUnit {
  if (scale === 'day' || scale === 'week') return 'day';
  if (scale === 'month') return 'week';
  return 'month';
}

const UNITS: TimeUnit[] = ['day', 'week', 'month', 'quarter', 'semester', 'year'];

/** Plus petite unité dont la plage tient dans widthPx avec un zoom autorisé ; marge de 5 % de chaque côté. */
export function fitToRange(start: ISODate, end: ISODate, widthPx: number): { scale: TimeUnit; zoom: number; origin: ISODate } {
  const days = Math.max(1, diffDays(start, end) + 1);
  const margin = Math.max(1, Math.round(days * 0.05));
  const total = days + 2 * margin;
  const origin = addDays(start, -margin);
  for (const u of UNITS) {
    const zoom = widthPx / (total * PX_PER_DAY[u]);
    if (zoom >= ZOOM_MIN) return { scale: u, zoom: Math.min(ZOOM_MAX, zoom), origin };
  }
  return { scale: 'year', zoom: ZOOM_MIN, origin };
}
