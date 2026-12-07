/** Vue Exécutive (spec §8.3) : bandes de phases, jalons majeurs, format 16:9 pour un comité. */
import type { WorkCalendar } from '../../domain/calendar';
import { addDays, addUnits, diffDays, formatFr, parts, startOfUnit, type ISODate } from '../../domain/dates';
import { itemBounds } from '../../domain/dependencies';
import { milestoneDate } from '../../domain/edit';
import type { Group, Item, Project, ViewSettings } from '../../domain/model';
import type { Scene, Shape } from '../scene';
import { milestoneIcon } from '../themes';
import type { ThemeTokens } from '../themes/tokens';
import { createTimeScale, fitToRange, type TimeScale } from '../timescale';
import { boxWidth, itemColor, MONTHS_FR } from '../timeline/layoutTimeline';

export const PROJECT_BAND = '__project__';
const MARGIN = 48;
const BAND_H = 84;
const BAND_GAP = 14;

function rangeLabel(a: ISODate, b: ISODate): string {
  return parts(a).y === parts(b).y ? `${formatFr(a).slice(0, 5)} – ${formatFr(b)}` : `${formatFr(a)} – ${formatFr(b)}`;
}

function periodTitle(a: ISODate, b: ISODate): string {
  const pa = parts(a), pb = parts(b);
  const ma = MONTHS_FR[pa.m - 1], mb = MONTHS_FR[pb.m - 1].toLowerCase();
  return pa.y === pb.y ? `${ma} – ${mb} ${pb.y}` : `${ma} ${pa.y} – ${mb} ${pb.y}`;
}

export function layoutExecutive(
  p: Project, _s: ViewSettings, _cal: WorkCalendar, theme: ThemeTokens, today: ISODate, width = 1600,
  /** Échelle imposée (aperçu pendant un glisser : la vue ne se recadre pas sous la souris). */
  fixed?: TimeScale,
): { scene: Scene; empty: boolean; scale: TimeScale } {
  const dated = p.items.map(it => ({ it, b: itemBounds(it) })).filter((x): x is { it: Item; b: { start: ISODate; end: ISODate } } => !!x.b);
  const height0 = Math.round((width * 9) / 16);
  if (dated.length === 0) {
    const ts = createTimeScale(today, 'month', 1);
    return { scene: { width, height: height0, headerHeight: 0, shapes: [] }, empty: true, scale: ts };
  }
  const lo = dated.reduce((m, x) => (x.b.start < m ? x.b.start : m), dated[0].b.start);
  const hi = dated.reduce((m, x) => (x.b.end > m ? x.b.end : m), dated[0].b.end);
  const fit = fitToRange(lo, hi, width - 2 * MARGIN);
  const base = createTimeScale(fit.origin, fit.scale, fit.zoom);
  const ts: TimeScale = fixed ?? { ...base, dateToX: d => base.dateToX(d) + MARGIN, xToDate: x => base.xToDate(x - MARGIN) };
  const right = width - MARGIN;
  const clampX = (x: number) => Math.max(MARGIN, Math.min(right, x));

  // Groupes : phases datées, sinon lots, sinon « Projet ».
  const parentOf = new Map(p.items.filter(i => i.kind === 'activity' && i.parentId).map(i => [i.id, (i as Extract<Item, { kind: 'activity' }>).parentId!]));
  const groupIdOf = (it: Item, axis: 'phaseId' | 'lotId') => it[axis] ?? (parentOf.has(it.id) ? p.items.find(x => x.id === parentOf.get(it.id))?.[axis] : undefined);
  const buildBands = (axis: 'phase' | 'lot') => {
    const key = axis === 'phase' ? 'phaseId' : 'lotId';
    return p.groups.filter(g => g.axis === axis).sort((a, b) => a.order - b.order).map((g: Group, idx) => {
      const mine = dated.filter(x => groupIdOf(x.it, key) === g.id);
      if (!mine.length) return null;
      const s = mine.reduce((m, x) => (x.b.start < m ? x.b.start : m), mine[0].b.start);
      const e = mine.reduce((m, x) => (x.b.end > m ? x.b.end : m), mine[0].b.end);
      const color = g.color ?? (theme.colorByPhase || axis === 'phase' ? theme.phasePalette[idx % theme.phasePalette.length] : theme.colors.bar);
      return { id: g.id, label: g.name, s, e, color, movable: true };
    }).filter((x): x is NonNullable<typeof x> => !!x);
  };
  let bands = buildBands('phase');
  if (!bands.length) bands = buildBands('lot');
  if (!bands.length) bands = [{ id: PROJECT_BAND, label: 'Projet', s: lo, e: hi, color: theme.phasePalette[0], movable: false }];

  // Bandes empilées si elles se chevauchent dans le temps.
  const laneEnds: ISODate[] = [];
  const bandLane = bands.map(b => {
    let lane = laneEnds.findIndex(end => end < b.s);
    if (lane < 0) { lane = laneEnds.length; laneEnds.push(b.s); }
    laneEnds[lane] = b.e;
    return lane;
  });

  const majors = p.items.filter(it => it.kind === 'milestone' && it.major && milestoneDate(it)) as Extract<Item, { kind: 'milestone' }>[];
  const fs = theme.fontSize + 2;
  // Jalons majeurs sur deux niveaux au plus, sans chevauchement.
  const levelBoxes: { x0: number; x1: number }[][] = [];
  const msPlaced = majors
    .map(m => ({ m, x: clampX(ts.dateToX(milestoneDate(m)!) + ts.pxPerDay / 2) }))
    .sort((a, b) => a.x - b.x)
    .map(({ m, x }) => {
      const d = m.date!;
      const dateLabel = (d.precision !== 'day' && d.rangeEnd ? `${formatFr(d.date)} – ${formatFr(d.rangeEnd)}` : formatFr(milestoneDate(m)!)) + (d.certainty === 'estimated' ? ' (estimé)' : '');
      const w = boxWidth((theme.milestoneStyle === 'card' ? '   ' : '') + m.name, dateLabel, fs);
      const cx = Math.max(MARGIN + w / 2, Math.min(right - w / 2, x));
      let level = 0;
      while ((levelBoxes[level] ?? []).some(b => cx - w / 2 < b.x1 + 8 && b.x0 - 8 < cx + w / 2)) level++;
      (levelBoxes[level] ??= []).push({ x0: cx - w / 2, x1: cx + w / 2 });
      return { m, x, cx, w, level, dateLabel };
    });

  const headerH = 150;
  const msTop = headerH + 20;
  const bandsTop = msTop + Math.max(1, levelBoxes.length) * 56 + 40;
  const bandsBottom = bandsTop + laneEnds.length * (BAND_H + BAND_GAP);
  const height = Math.max(height0, bandsBottom + 80);

  const shapes: Shape[] = [];
  shapes.push({ kind: 'text', x: MARGIN, y: 44, label: 'FEUILLE DE ROUTE · COMITÉ DE PILOTAGE', size: 12, weight: 600, color: theme.milestoneStyle === 'card' ? theme.phasePalette[1] : theme.colors.bar });
  shapes.push({ kind: 'text', x: MARGIN, y: 86, label: p.name, size: 34, weight: 700 });
  shapes.push({ kind: 'text', x: MARGIN, y: 116, label: periodTitle(lo, hi), size: 16, weight: 400, color: theme.colors.header });
  shapes.push({ kind: 'text', x: right, y: 44, label: `Situation au ${formatFr(today)}`, size: 13, weight: 400, color: theme.colors.header, anchor: 'end' });
  shapes.push({ kind: 'text', x: right, y: 64, label: `Jalons majeurs : ${majors.length}`, size: 13, weight: 400, color: theme.colors.header, anchor: 'end' });

  // Graduations : trimestres (≤ 2 ans) ou années.
  const unit = diffDays(lo, hi) <= 730 ? 'quarter' : 'year';
  for (let d = startOfUnit(ts.xToDate(MARGIN), unit), guard = 0; d <= addDays(hi, 1) && guard < 60; d = addUnits(d, unit, 1), guard++) {
    const x = ts.dateToX(d);
    if (x < MARGIN - 1 || x > right) continue;
    const { y, m } = parts(d);
    shapes.push({ kind: 'gridLine', x, major: true });
    shapes.push({ kind: 'text', x: x + 6, y: headerH + 8, label: unit === 'year' ? String(y) : `T${Math.floor((m - 1) / 3) + 1} ${y}`, size: 13, weight: 600, color: theme.colors.header });
  }
  if (today >= lo && today <= hi) shapes.push({ kind: 'todayLine', x: ts.dateToX(today) + ts.pxPerDay / 2 });

  bands.forEach((b, i) => {
    const x0 = clampX(ts.dateToX(b.s));
    const x1 = clampX(ts.dateToX(b.e) + ts.pxPerDay);
    shapes.push({
      kind: 'phaseBand', id: b.id, x: x0, w: Math.max(24, x1 - x0), y: bandsTop + bandLane[i] * (BAND_H + BAND_GAP), h: BAND_H,
      label: b.label, dates: rangeLabel(b.s, b.e), color: b.color, handles: b.movable ? ['move-x'] : [],
    });
  });

  for (const pl of msPlaced) {
    shapes.push({
      kind: 'event', id: pl.m.id, x: pl.x, boxX: pl.cx, y: msTop + 18 + pl.level * 56, w: pl.w, axisY: bandsTop - 12,
      label: pl.m.name, dateLabel: pl.dateLabel, color: itemColor(p, pl.m, theme), isMilestone: true, highlight: false,
      estimated: pl.m.date!.certainty === 'estimated', handles: ['move-x'],
      ...(theme.milestoneStyle === 'card' ? { icon: milestoneIcon(pl.m.name, pl.m.category) } : {}),
    });
  }

  shapes.push({ kind: 'text', x: MARGIN, y: height - 28, label: theme.milestoneStyle === 'card' ? '■ Jalon majeur   ▬ Phase   | Aujourd’hui' : '◆ Jalon majeur   ▬ Phase   | Aujourd’hui', size: 12, weight: 400, color: theme.colors.header });

  return { scene: { width, height, headerHeight: 0, shapes }, empty: false, scale: ts };
}
