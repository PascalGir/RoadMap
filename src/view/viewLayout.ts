/** Point d'entrée unique des vues : éditeur, vignettes et export utilisent exactement le même calcul. */
import type { WorkCalendar } from '../domain/calendar';
import { addUnits, endOfUnit, maxISO, minISO, startOfUnit, type ISODate } from '../domain/dates';
import { itemBounds } from '../domain/dependencies';
import type { ID, Project, ViewSettings } from '../domain/model';
import { layoutExecutive } from './executive/layoutExecutive';
import { layoutGantt, type GanttRow } from './gantt/layoutGantt';
import type { Scene } from './scene';
import type { ThemeTokens } from './themes/tokens';
import { layoutTimeline } from './timeline/layoutTimeline';
import { createTimeScale, type TimeScale } from './timescale';

export type ViewName = 'gantt' | 'timeline' | 'executive';

/** Plage affichée : éléments datés + bornes du projet + aujourd'hui, avec marges. */
export function displayRange(p: Project, today: ISODate, extra?: ISODate): { start: ISODate; end: ISODate } {
  let lo: ISODate | null = null;
  let hi: ISODate | null = null;
  const take = (d?: ISODate | null) => {
    if (!d) return;
    lo = lo ? minISO(lo, d) : d;
    hi = hi ? maxISO(hi, d) : d;
  };
  for (const it of p.items) {
    const b = itemBounds(it);
    if (b) { take(b.start); take(b.end); }
    if (it.kind === 'milestone' && it.date?.date) take(it.date.date);
  }
  take(p.startDate); take(p.endDate); take(today); take(extra);
  return { start: startOfUnit(addUnits(lo ?? today, 'month', -1), 'month'), end: endOfUnit(addUnits(hi ?? today, 'month', 3), 'month') };
}

export interface LayoutArgs {
  project: Project;
  settings: ViewSettings;
  cal: WorkCalendar;
  theme: ThemeTokens;
  today: ISODate;
  extraDate?: ISODate;
  /** Largeur de la vue Exécutive (1600 par défaut). */
  width?: number;
  /** Aperçu d'un glisser : garder la plage et l'échelle de la vue de départ. */
  fixedRange?: { start: ISODate; end: ISODate };
  fixedScale?: TimeScale;
}

export interface ViewLayout {
  scene: Scene;
  empty: boolean;
  scale: TimeScale;
  range: { start: ISODate; end: ISODate };
  rows?: GanttRow[];
  unplanned?: ID[];
}

export function layoutFor(view: ViewName, a: LayoutArgs): ViewLayout {
  const range = a.fixedRange ?? displayRange(a.project, a.today, a.extraDate);
  if (view === 'executive') {
    const l = layoutExecutive(a.project, a.settings, a.cal, a.theme, a.today, a.width ?? 1600, a.fixedScale);
    return { ...l, range };
  }
  const ts = a.fixedScale ?? createTimeScale(range.start, a.settings.scale, a.settings.zoom);
  // La Chronologie garde une largeur lisible même si le Gantt est à l'échelle Trimestre ou Année.
  const tl = a.fixedScale ?? (ts.pxPerDay < 3 ? createTimeScale(range.start, 'month', 0.75) : ts);
  if (view === 'timeline') return { ...layoutTimeline(a.project, a.settings, tl, a.cal, a.theme, range, a.today), scale: tl, range };
  const g = layoutGantt(a.project, a.settings, ts, a.cal, a.theme, range, a.today);
  const empty = !g.scene.shapes.some(s => s.kind === 'bar' || s.kind === 'milestone');
  return { scene: g.scene, empty, scale: ts, range, rows: g.rows, unplanned: g.unplanned };
}
